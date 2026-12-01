# Deployment

v1 runs on one DigitalOcean droplet: `infra/` (Terraform) creates the host, `docker-compose.prod.yml` runs the app
on it, and a pull-based updater keeps it current. The GitHub workflows that run the Terraform and re-tag images
`:prod` are #43 and #44.

## What runs on the host

```
Internet ──▶ DO firewall (22 from ssh_allowed_cidrs; 80, 443 from anywhere) ──▶ droplet
                                                                                  │
                                                                                  ▼
                                                                                Caddy
                                                              ┌────────────────────┴───────────────────┐
                                                        APP_HOST (public)                        AUTH_HOST (public)
                                                              │                                          │
                                                              ▼                                          ▼
                                                           web:3000                                  keycloak:8080
                                                              │                              (/admin, /realms/master → 404)
                                                              ▼
                                                           api (internal only)
                                                 ┌────────────┼─────────────┐
                                                 ▼            ▼             ▼
                                          postgres-app   rabbitmq        eda (internal only)
                                                              │
                                                 ┌────────────┴─────────────┐
                                                 ▼                          ▼
                                            training (internal)     evaluation (internal)

                                          postgres-keycloak (internal only, behind keycloak)
                                          127.0.0.1:8080 → keycloak admin console (SSH tunnel only)
```

Only `web` and `keycloak` are reachable from the internet, both through Caddy (`deploy/Caddyfile`). Everything else —
the API, EDA, RabbitMQ, both Postgres instances and the training/evaluation workers — has no published port; the web
app reaches the API only through its own `/api/proxy/*`, and the API reaches EDA, RabbitMQ and Postgres over the
compose network. Keycloak's admin console and master realm are blocked at Caddy; admins reach them only through an
SSH tunnel to the host's loopback (`127.0.0.1:8080`).

`docker-compose.prod.yml` (next to this doc's parent, cloned to the host by `infra/cloud-init.yaml.tftpl`) runs:

| Service | |
| --- | --- |
| `caddy` | Terminates HTTPS for `APP_HOST` and `AUTH_HOST` (Let's Encrypt, `ACME_EMAIL`) |
| `keycloak` | Production mode (`start --import-realm`), behind Caddy (`KC_PROXY_HEADERS=xforwarded`) |
| `postgres-app`, `postgres-keycloak` | Not published |
| `rabbitmq` | `rabbitmq:4.1-management`, not published, config from `deploy/rabbitmq/rabbitmq.conf` |
| `migrate` | Applies EF Core migrations, then exits; `api` waits for it to finish |
| `api`, `web`, `eda`, `training`, `evaluation` | The `:prod`-tagged images from GHCR, configured from `.env` |

Every image is `ghcr.io/dcl10/helix-reborn-<name>:${HELIX_IMAGE_TAG:-prod}` — there's no `build:` on the host.
Object storage is DigitalOcean Spaces (`SPACES_*` in `.env`), not RustFS.

## Infrastructure

`infra/` creates:

| Resource | |
| --- | --- |
| Droplet | Ubuntu 24.04, `s-4vcpu-8gb` by default (training is CPU-heavy), monitoring on, tagged `helix-host` |
| Block-storage volume | Mounted at `/mnt/helix-data`. Holds Docker's data (both databases, images) and the checkout. Not protected: `terraform destroy` deletes it. |
| Reserved IP | The hostnames come from it, so they survive the droplet being replaced |
| Cloud firewall | SSH (22) only from `ssh_allowed_cidrs`; 80 and 443 from anywhere; ICMP |
| SSH key | Yours, for `root` |
| Project | Groups the droplet, volume, reserved IP and Spaces bucket in the control panel |
| DNS records | Only with `domain` set: `app` and `auth` A records. Without one, the hostnames are `app.<ip>.sslip.io` and `auth.<ip>.sslip.io` (sslip.io resolves them to the IP; no DNS to manage). |
| Spaces bucket | `digitalocean_spaces_bucket.app`: private, for datasets, plots and models (see [architecture.md](architecture.md#storage-layout-s3)). Not force-destroyed: tearing down the host must not delete users' data. |
| Spaces key | `digitalocean_spaces_key.app`: a key scoped to read/write only that bucket, for the app's `.env` |

On first boot, cloud-init (`infra/cloud-init.yaml.tftpl`) mounts the volume, adds 2 GB of swap, installs Docker
Engine and the Compose plugin from Docker's apt repository with its data on the volume, and clones the repo to
`/mnt/helix-data/helix-reborn`. The droplet **pulls** the app's images; it doesn't build them. It then runs
`deploy/init-env.sh` to create `.env` with the hostnames filled in, and installs and enables
`deploy/systemd/helix-update.timer`, which is what actually deploys and updates the app (see
[Deploying updates](#deploying-updates) below).

**Changing cloud-init** (for example editing `cloud-init.yaml.tftpl`) only takes effect on a droplet's first boot;
Terraform ignores later changes to it for an existing droplet. Apply one with
`terraform apply -replace=digitalocean_droplet.host`. That's safe: everything that matters (the checkout, `.env`,
both databases) lives on the volume, which the new droplet reattaches.

### One-time manual steps

Two things exist before this Terraform runs, and aren't managed by it:

1. **The remote state bucket.** In the DigitalOcean control panel, create a Spaces bucket for Terraform state
   (private ACL). This is separate from the app's own bucket that Terraform creates.
2. **A Spaces key with access to that bucket.** Control panel → **API** → **Spaces Keys** → generate a new key.
   Used as the backend's credentials (`AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY`), not the app's own Spaces key
   (`spaces_access_key_id` / `spaces_secret_key` outputs below), which Terraform creates for you.

### Variables

Set in `terraform.tfvars` (gitignored; start from `infra/terraform.tfvars.example`):

| Variable | Default | |
| --- | --- | --- |
| `name` | `"helix"` | Prefix for every resource this creates |
| `region` | `"lon1"` | DigitalOcean region for the droplet, volume, reserved IP and Spaces bucket |
| `droplet_size` | `"s-4vcpu-8gb"` | Host size |
| `data_volume_size_gb` | `50` | Size of the data volume |
| `ssh_public_key` | *(required)* | Public key allowed to SSH in as root |
| `ssh_allowed_cidrs` | *(required)* | CIDRs allowed to SSH in, e.g. `["203.0.113.7/32"]`. Never `0.0.0.0/0`. |
| `domain` | `""` | A domain in this DigitalOcean account, for `app.<domain>` / `auth.<domain>`. Empty uses sslip.io hostnames. |
| `repo_url` | `"https://github.com/dcl10/helix-reborn.git"` | Repo the droplet clones |
| `repo_ref` | `"main"` | Branch or tag the droplet checks out on first boot |
| `spaces_bucket_name` | *(required)* | Name of the app's Spaces bucket; must be globally unique across all of DigitalOcean |

### Running it locally

```bash
cd infra
cp terraform.tfvars.example terraform.tfvars     # your SSH key, allowed CIDRs and a unique bucket name
cp backend.hcl.example backend.hcl               # the state bucket's name and endpoint

export AWS_ACCESS_KEY_ID=...                     # the Spaces key with access to the state bucket
export AWS_SECRET_ACCESS_KEY=...
export DIGITALOCEAN_TOKEN=...                    # your own DigitalOcean API token
export SPACES_ACCESS_KEY_ID=...                  # an account-level Spaces key, for creating the app bucket and key
export SPACES_SECRET_ACCESS_KEY=...

terraform init -backend-config=backend.hcl
terraform plan                                   # read it
terraform apply
terraform output                                 # app_url, auth_url, ssh, admin_console_tunnel, spaces_bucket, ...
```

`backend.hcl` and `terraform.tfvars` are both gitignored; never commit either.

### Outputs

| Output | | |
| --- | --- | --- |
| `ip_address` | The host's reserved IP | |
| `app_url` | Where users use the app | |
| `auth_url` | Keycloak's public URL (sign-in only; the admin console isn't served here) | |
| `ssh` | `ssh root@<ip>` | |
| `admin_console_tunnel` | Forwards the Keycloak admin console to `http://localhost:8080/admin` | |
| `app_dir` | Where the checkout lives on the host | |
| `spaces_bucket` | Name of the app's Spaces bucket | |
| `spaces_endpoint` | The Spaces S3 endpoint for the app's region | |
| `spaces_access_key_id` | Access key ID for the app's bucket-scoped Spaces key | sensitive |
| `spaces_secret_key` | Secret key for the app's bucket-scoped Spaces key | sensitive |

The last four go in the droplet's `.env` as the app's own S3 configuration (`SPACES_*`, below).

### Teardown

```bash
terraform destroy
```

This deletes the droplet, volume, reserved IP, firewall, project and DNS records. The app's Spaces bucket
(`digitalocean_spaces_bucket.app`) is **not** force-destroyed: if it still has objects in it, `terraform destroy`
fails on that resource rather than silently deleting users' datasets and models. Empty the bucket by hand first if
you really want it gone, or leave it (and its scoped key) in place and only destroy everything else by targeting:
`terraform destroy -target=digitalocean_droplet.host -target=digitalocean_volume.data -target=digitalocean_reserved_ip.host`.

## First deployment

The droplet pulls images tagged `:prod`; those tags don't exist until `deploy.yml` (#44) has re-tagged a build at
least once. Run it (against a known-good commit on `main`) before doing any of this.

1. **Apply the Terraform**, as in [Running it locally](#running-it-locally) above, and note `terraform output`:
   `ssh`, `app_url`, `auth_url`, `admin_console_tunnel`, `spaces_bucket`, `spaces_endpoint`,
   `spaces_access_key_id`, `spaces_secret_key`.
2. **Wait for first boot**: `ssh root@<ip> cloud-init status --wait`. Cloud-init clones the repo, runs
   `deploy/init-env.sh` to create `/mnt/helix-data/helix-reborn/.env` with the hostnames and generated secrets
   filled in, and installs `helix-update.timer` (not started yet — `.env` isn't complete).
3. **Fill in `.env`**: `ssh root@<ip>`, then edit `/mnt/helix-data/helix-reborn/.env` (root-only, mode 600). Set
   `ACME_EMAIL`, the `SMTP_*` settings, and `SPACES_ENDPOINT` / `SPACES_REGION` / `SPACES_BUCKET` /
   `SPACES_ACCESS_KEY_ID` / `SPACES_SECRET_KEY` from the Terraform outputs above. Leave
   `KEYCLOAK_WEB_CLIENT_SECRET` and `KEYCLOAK_API_CLIENT_SECRET` blank for now — compose refuses to start without
   the other required values.
4. **Start the stack**: `systemctl start helix-update`. The first run pulls the `:prod` images, checks out the
   commit they were built from, and brings up the stack; Keycloak imports the `helix` realm with the production
   URLs and SMTP settings, and Caddy fetches certificates. The timer then keeps running every 2 minutes
   (`systemctl status helix-update.timer`).
5. **Client secrets**: open the tunnel (`$(terraform output -raw admin_console_tunnel)`, or
   `ssh -N -L 8080:127.0.0.1:8080 root@<ip>`), sign in to `http://localhost:8080/admin` with the bootstrap admin
   (`KC_BOOTSTRAP_ADMIN_USERNAME` / `KC_BOOTSTRAP_ADMIN_PASSWORD` from `.env`), and copy the `helix-web` and
   `helix-api` client secrets (realm **helix** → **Clients** → **Credentials**) into `.env`'s
   `KEYCLOAK_WEB_CLIENT_SECRET` / `KEYCLOAK_API_CLIENT_SECRET`. `docker compose -f docker-compose.prod.yml up -d`
   (or wait for the next timer run) picks them up.
6. **Permanent Keycloak admin**: `deploy/keycloak-admin.sh <your-admin-username>` asks for a password, points the
   master realm's admin console at the tunnel address, creates that admin, and deletes the temporary bootstrap
   admin. Then remove `KC_BOOTSTRAP_ADMIN_PASSWORD` from `.env`.
7. **First app admin**: through the tunnel, create yourself in the **helix** realm with the `helix-admin` role, as
   in [auth-setup.md](auth-setup.md#bootstrapping-the-first-admin), and sign in at `app_url`.

## Deploying updates

Run the `deploy.yml` workflow (#44) against the commit you want live; it re-tags that build's images `:prod`. The
`helix-update` timer on the droplet notices within about 2 minutes: it pulls the new images, reads the git revision
from the API image's `org.opencontainers.image.revision` label, checks out that commit (so the compose file and
Caddyfile on disk match what's running), and runs `docker compose up -d`. `migrate` reruns before `api` restarts
(`depends_on`), applying any new EF Core migrations. Nothing connects into the droplet from GitHub; the droplet pulls.

## Rollback

Run `deploy.yml` with an older SHA. It re-tags that build's images `:prod`, and the next `helix-update` run rolls
the droplet back to them and checks out the matching commit. A rollback that crosses a migration never designed to
be reversed needs a manual fix; check the migration history before rolling back across one.

## Viewing logs

```bash
ssh root@<ip> journalctl -u helix-update              # each run: pulled, checked out, what changed
ssh root@<ip> journalctl -u helix-update -f            # follow
cd /mnt/helix-data/helix-reborn && docker compose -f docker-compose.prod.yml logs -f api web keycloak
```

## Admin access

| What | How |
| --- | --- |
| Shell | `ssh root@<ip>`, only from `ssh_allowed_cidrs` |
| Keycloak admin console | `ssh -N -L 8080:127.0.0.1:8080 root@<ip>`, then `http://localhost:8080/admin`. `AUTH_HOST` answers 404 for `/admin` and `/realms/master`, so nobody reaches the console or the master realm's token endpoint from outside. |
| `.env` | `/mnt/helix-data/helix-reborn/.env`, root-only. After a manual change, `docker compose -f docker-compose.prod.yml up -d` applies it (or wait for the next `helix-update` run). |

To let someone else SSH in, add their IP to `ssh_allowed_cidrs` and `terraform apply`.

## Data and backups

Everything that matters lives on the block-storage volume at `/mnt/helix-data`: both Postgres databases, the
checkout and `.env`. Object storage (datasets, plots, models) is DigitalOcean Spaces, not the volume.

- **Postgres**: back up with `pg_dump`, e.g.
  `docker compose -f docker-compose.prod.yml exec postgres-app pg_dump -U helix helix > helix-$(date +%F).sql`
  (and the same for `postgres-keycloak` / `keycloak`). Restore with `psql` against a fresh `postgres-app` /
  `postgres-keycloak` volume.
- **Spaces**: already redundant object storage; nothing extra to back up there, but `terraform destroy` never
  force-deletes the bucket (see [Teardown](#teardown)) so it isn't lost by accident.
- **The volume itself**: take snapshots before infrastructure changes (control panel **Volumes → Take snapshot**, or
  `doctl compute volume snapshot <volume-id> --snapshot-name <name>`). Replacing the droplet
  (`terraform apply -replace=digitalocean_droplet.host`) reattaches the volume; the new droplet's first boot finds
  the existing checkout and `.env` and leaves them alone.
