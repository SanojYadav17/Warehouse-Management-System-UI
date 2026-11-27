import { expect, test, type Page } from "@playwright/test";

function requireEnv(name: string): string {
  const val = process.env[name];
  if (!val) {
    throw new Error(
      `Missing required environment variable ${name} for Playwright tests.`
    );
  }
  return val;
}

const creds = {
  admin: {
    username: () => requireEnv("EVAL_ADMIN_USERNAME"),
    password: () => requireEnv("EVAL_ADMIN_PASSWORD"),
  },
  auditor: {
    username: () => requireEnv("EVAL_AUDITOR_USERNAME"),
    password: () => requireEnv("EVAL_AUDITOR_PASSWORD"),
  },
  technician: {
    username: () => requireEnv("EVAL_TECHNICIAN_USERNAME"),
    password: () => requireEnv("EVAL_TECHNICIAN_PASSWORD"),
  },
};

async function signIn(page: Page, username: string, password: string) {
  await page.goto("/");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByRole("heading", { name: "Warehouse Floor Map" })
  ).toBeVisible();
}

async function getFirstFreeBayCode(page: Page): Promise<string> {
  const firstFree = page.locator('button.bay-tile[data-state="free"]').first();
  await expect(firstFree).toBeVisible();
  const testId = await firstFree.getAttribute("data-testid");
  if (!testId || !testId.startsWith("bay-")) {
    throw new Error("Could not find a free storage bay.");
  }
  return testId.replace("bay-", "");
}

test.describe("BayGrid WMS end-to-end workflows", () => {
  test("technician loads, validates duplicates, persists across reload, and unloads pallet", async ({
    page,
  }) => {
    await signIn(
      page,
      creds.technician.username(),
      creds.technician.password()
    );

    // Role-based navigation check: Technician cannot see Auditor Dashboard or Users
    await expect(page.getByRole("button", { name: "Floor Map" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Shuttle Status" })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Auditor Dashboard" })
    ).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Users" })).toHaveCount(0);

    // 5x5 grid: A1 transfer point + 24 storage bays
    const bayA1 = page.getByTestId("bay-A1");
    await expect(bayA1).toHaveAttribute("data-state", "transfer");
    await expect(bayA1).toContainText("TRANSFER");

    const targetCode = await getFirstFreeBayCode(page);
    const targetBay = page.getByTestId(`bay-${targetCode}`);
    await expect(targetBay).toHaveAttribute("data-state", "free");
    await targetBay.click();

    await page.getByRole("button", { name: `Load to ${targetCode}` }).click();
    const dialog = page.getByRole("dialog", { name: "Load Pallet" });
    await expect(dialog).toBeVisible();

    const uniqueSuffix = Date.now().toString().slice(-5);
    const palletNum = `PLT-E2E-${uniqueSuffix}`;
    const barcode = `BC-E2E-${uniqueSuffix}`;

    await dialog.getByLabel(/Pallet number/i).fill(palletNum);
    await dialog.getByLabel(/Barcode/i).fill(barcode);
    await dialog.getByLabel(/Item \/ product name/i).fill("Precision Couplers");
    await dialog.getByLabel(/Quantity/i).fill("24");
    await expect(dialog.getByLabel(/Destination bay/i)).toHaveValue(targetCode);
    await dialog.getByRole("button", { name: "Load & Transfer" }).click();

    await expect(dialog).toBeHidden();
    await expect(targetBay).toHaveAttribute("data-state", "occupied");
    await expect(page.getByTestId("pallet-details")).toContainText(palletNum);
    await expect(page.getByTestId("pallet-details")).toContainText(barcode);
    await expect(page.getByTestId("pallet-details")).toContainText(
      "Precision Couplers"
    );

    // Duplicate pallet number validation error
    await page.getByRole("button", { name: "Load Pallet", exact: true }).click();
    const dupDialog = page.getByRole("dialog", { name: "Load Pallet" });
    await dupDialog.getByLabel(/Pallet number/i).fill(palletNum);
    await dupDialog.getByLabel(/Barcode/i).fill(`BC-OTHER-${uniqueSuffix}`);
    await dupDialog.getByLabel(/Item \/ product name/i).fill("Duplicate Test");
    await dupDialog.getByLabel(/Quantity/i).fill("5");
    await dupDialog.getByRole("button", { name: "Load & Transfer" }).click();
    await expect(dupDialog.getByRole("alert")).toContainText(
      "already in warehouse stock"
    );
    await dupDialog.getByRole("button", { name: "Cancel" }).click();

    // Verify persistence in DB after full page reload
    await page.reload();
    await expect(page.getByTestId(`bay-${targetCode}`)).toHaveAttribute(
      "data-state",
      "occupied"
    );
    await page.getByTestId(`bay-${targetCode}`).click();
    await expect(page.getByTestId("pallet-details")).toContainText(palletNum);

    // Unload target bay cleanly
    await page.getByRole("button", { name: "Unload Pallet" }).click();
    const unloadDialog = page.getByRole("dialog", { name: "Confirm Unload" });
    await unloadDialog.getByRole("button", { name: "Confirm Unload" }).click();
    await expect(unloadDialog).toBeHidden();
    await expect(page.getByTestId(`bay-${targetCode}`)).toHaveAttribute(
      "data-state",
      "free"
    );
  });

  test("map updates across sessions within 5 seconds", async ({ browser }) => {
    const techCtx = await browser.newContext();
    const auditorCtx = await browser.newContext();
    const techPage = await techCtx.newPage();
    const auditorPage = await auditorCtx.newPage();

    try {
      await signIn(
        techPage,
        creds.technician.username(),
        creds.technician.password()
      );
      await signIn(
        auditorPage,
        creds.auditor.username(),
        creds.auditor.password()
      );

      const syncCode = await getFirstFreeBayCode(techPage);
      await expect(auditorPage.getByTestId(`bay-${syncCode}`)).toHaveAttribute(
        "data-state",
        "free"
      );

      // Technician loads syncCode
      await techPage.getByTestId(`bay-${syncCode}`).click();
      await techPage.getByRole("button", { name: `Load to ${syncCode}` }).click();
      const suffix = Date.now().toString().slice(-5);
      const dialog = techPage.getByRole("dialog", { name: "Load Pallet" });
      await dialog.getByLabel(/Pallet number/i).fill(`PLT-SYNC-${suffix}`);
      await dialog.getByLabel(/Barcode/i).fill(`BC-SYNC-${suffix}`);
      await dialog.getByLabel(/Item \/ product name/i).fill("Sync Sensors");
      await dialog.getByLabel(/Quantity/i).fill("12");
      await dialog.getByRole("button", { name: "Load & Transfer" }).click();

      // Auditor sees bay turn occupied within 5 seconds without reload
      await expect(auditorPage.getByTestId(`bay-${syncCode}`)).toHaveAttribute(
        "data-state",
        "occupied",
        { timeout: 5000 }
      );

      // Technician unloads bay and Auditor sees it become free within 5 seconds
      await techPage.getByTestId(`bay-${syncCode}`).click();
      await techPage.getByRole("button", { name: "Unload Pallet" }).click();
      await techPage
        .getByRole("dialog", { name: "Confirm Unload" })
        .getByRole("button", { name: "Confirm Unload" })
        .click();

      await expect(auditorPage.getByTestId(`bay-${syncCode}`)).toHaveAttribute(
        "data-state",
        "free",
        { timeout: 5000 }
      );
    } finally {
      await techCtx.close();
      await auditorCtx.close();
    }
  });

  test("auditor has read-only floor map, shuttle view, and 7-day dashboard", async ({
    page,
  }) => {
    await signIn(page, creds.auditor.username(), creds.auditor.password());

    // Read-only floor map
    await expect(page.getByRole("button", { name: "Load Pallet" })).toHaveCount(0);
    const firstOccupied = page
      .locator('button.bay-tile[data-state="occupied"]')
      .first();
    await expect(firstOccupied).toBeVisible();
    await firstOccupied.click();
    await expect(page.getByTestId("pallet-details")).toBeVisible();
    await expect(page.getByRole("button", { name: "Unload Pallet" })).toHaveCount(
      0
    );

    // Shuttle status
    await page.getByRole("button", { name: "Shuttle Status" }).click();
    await expect(page.getByRole("heading", { name: "Shuttle Status" })).toBeVisible();
    await expect(page.getByText("SH-01")).toBeVisible();
    await expect(page.getByText("READY").first()).toBeVisible();
    await expect(page.getByText(/\d+%/)).toBeVisible();

    // Auditor dashboard
    await page.getByRole("button", { name: "Auditor Dashboard" }).click();
    await expect(
      page.getByRole("heading", { name: "Auditor Dashboard" })
    ).toBeVisible();
    await expect(
      page.getByRole("img", {
        name: /Bar chart of occupied and free storage locations/i,
      })
    ).toBeVisible();

    // Search filter narrows stocked pallet inspection table
    const firstPalletNum = (
      await page.locator(".pallets-table tbody tr td").first().textContent()
    )?.trim();
    expect(firstPalletNum).toBeTruthy();
    await page.getByPlaceholder(/Filter location/i).fill(firstPalletNum!);
    await expect(page.getByRole("cell", { name: firstPalletNum! })).toBeVisible();
  });

  test("admin creates user, reassigns role, resets password, and removes access", async ({
    page,
  }) => {
    await signIn(page, creds.admin.username(), creds.admin.password());

    await page.getByRole("button", { name: "Users" }).click();
    await expect(
      page.getByRole("heading", { name: "User Administration" })
    ).toBeVisible();

    const tempUser = `e2e_worker_${Date.now().toString().slice(-4)}`;
    await page.getByRole("button", { name: "Create User" }).click();
    const createDlg = page.getByRole("dialog", { name: "Create User" });
    await createDlg.getByLabel(/Username/i).fill(tempUser);
    await createDlg.getByLabel(/^Password/i).fill("TempPass1234!");
    await createDlg.getByLabel(/Role/i).selectOption("technician");
    await createDlg.getByRole("button", { name: "Create User" }).click();
    await expect(createDlg).toBeHidden();

    const row = page.getByTestId(`user-row-${tempUser}`);
    await expect(row).toBeVisible();

    // Reassign role to auditor
    await row.getByLabel(`Role for ${tempUser}`).selectOption("auditor");
    await row.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("status")).toContainText("auditor");

    // Reset password
    await row.getByRole("button", { name: "Reset password" }).click();
    const resetDlg = page.getByRole("dialog", { name: "Reset Password" });
    await resetDlg.getByLabel(/New password/i).fill("UpdatedPass5678!");
    await resetDlg.getByRole("button", { name: "Update Password" }).click();
    await expect(resetDlg).toBeHidden();
    await expect(page.getByRole("status")).toContainText("Password updated");

    // Remove access
    await row.getByRole("button", { name: "Remove" }).click();
    const removeDlg = page.getByRole("dialog", { name: "Remove User Access" });
    await removeDlg.getByRole("button", { name: "Remove Access" }).click();
    await expect(removeDlg).toBeHidden();
    await expect(row).toHaveCount(0);
  });

  test("responsive mobile viewport fits without horizontal overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(
      page,
      creds.technician.username(),
      creds.technician.password()
    );

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(hasHorizontalOverflow).toBe(false);

    // Collapsed menu button should be usable on narrow screen
    const menuBtn = page.getByRole("button", { name: "Menu" });
    await expect(menuBtn).toBeVisible();
    await menuBtn.click();
    await page.getByRole("button", { name: "Shuttle Status" }).click();
    await expect(
      page.getByRole("heading", { name: "Shuttle Status" })
    ).toBeVisible();
  });
});
