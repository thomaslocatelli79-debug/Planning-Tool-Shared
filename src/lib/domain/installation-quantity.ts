export type InstallationProductChoice = {
  code: string;
  label: string;
  plannedQuantity: number | null;
  previouslyInstalled?: number | null;
};

export type InstallationContractorChoice = {
  id: string;
  name: string;
};

export type InstallationFormContext = {
  products: InstallationProductChoice[];
  extraProducts: Array<{ code: string; label: string }>;
  contractors: InstallationContractorChoice[];
};
