/**
 * Branding visibile del prodotto.
 * Indipendente da ETICHETTA_AZIENDA e dagli identificatori di upgrade Windows.
 */
export const PRODUCT_NAME = "Planning Tool";

/**
 * Identità NSIS / cartella binari / voce uninstall.
 * Cambiarla creerebbe una seconda installazione e non un upgrade in-place.
 */
export const WINDOWS_INSTALL_PRODUCT_NAME = "Planning Tool";
export const WINDOWS_NSIS_DISPLAY_NAME = PRODUCT_NAME;
export const WINDOWS_BUNDLE_IDENTIFIER = "com.planningtool.app";
export const WINDOWS_DATA_FOLDER = "PlanningTool";
export const WINDOWS_MAIN_BINARY = "planning-tool";
export const WINDOWS_SETUP_ARTIFACT = "PlanningTool-Setup.exe";
export const WINDOWS_NSIS_TEMPLATE = "windows/installer.nsi";

/** Intestazione documenti/PDF. Indipendente da ETICHETTA_AZIENDA. */
export const PRODUCT_NAME_DOCUMENT_HEADER = PRODUCT_NAME.toUpperCase();

export function pageTitle(page: string): string {
  const trimmed = page.trim();
  if (!trimmed) return PRODUCT_NAME;
  return `${trimmed} - ${PRODUCT_NAME}`;
}
