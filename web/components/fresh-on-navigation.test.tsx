import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { FreshOnNavigation } from "@/components/fresh-on-navigation";

const router = vi.hoisted(() => ({ bfcacheId: "_b_1_" }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

function Page() {
  return (
    <FreshOnNavigation>
      <input aria-label="Name" />
    </FreshOnNavigation>
  );
}

describe("FreshOnNavigation", () => {
  beforeEach(() => {
    router.bfcacheId = "_b_1_";
  });

  it("clears input when the page is freshly navigated to", async () => {
    const { rerender } = render(<Page />);
    await userEvent.type(screen.getByLabelText("Name"), "draft");

    router.bfcacheId = "_b_2_";
    rerender(<Page />);

    expect(screen.getByLabelText("Name")).toHaveValue("");
  });

  it("keeps input when the navigation is unchanged", async () => {
    const { rerender } = render(<Page />);
    await userEvent.type(screen.getByLabelText("Name"), "draft");

    rerender(<Page />);

    expect(screen.getByLabelText("Name")).toHaveValue("draft");
  });
});
