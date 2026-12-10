# Docs

One file per topic, created by the issue that builds that part of the app.

| Doc | What it covers |
| --- | --- |
| [architecture.md](architecture.md) | Components, design rules, auth, storage layout, messaging contracts, model artifacts, configuration, local ports, delivery |
| [local-development.md](local-development.md) | Prerequisites, starting and stopping dependencies, URLs/ports/credentials, resetting data |
| [auth-setup.md](auth-setup.md) | Local services, realm import, client settings, client secrets, bootstrapping the first admin, inviting users, re-importing the realm |
| [web.md](web.md) | Running it, layout, public pages, sign-in and the session, stack, shadcn components |
| [api.md](api.md) | Project layout, configuration, auth, running it, migrations, tests |
| [python-services.md](python-services.md) | Workspace layout, helix-core vs a service, commands, conventions, tests |
| [contracts.md](contracts.md) | Why the message contracts exist, each message with an example, ack/reject rules, how to regenerate them |
| [pipelines.md](pipelines.md) | Pipeline specs and their validation, the step registry and catalog, every step, the training worker (algorithm, metrics, outputs), ONNX export (input/output contract, label encoding, parity check, adding a converter), model metadata |
| [evaluation.md](evaluation.md) | The evaluation worker: inputs/outputs, the ONNX model adapter, the step framework, metrics definitions |
| [deployment.md](deployment.md) | What runs on the host, infrastructure (Terraform), first deployment, deploying updates, rollback, logs, admin access, backups |
| [user-guide.md](user-guide.md) | For researchers using the app: signing in, experiments, uploading data, EDA, building and running a pipeline, evaluation, predicting on new data, downloading files and ONNX, limits |

When you add a doc, add a row here.
