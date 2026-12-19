const MB = 1024 * 1024;

/** Soft limits: the user is warned, never blocked. */
export const LIMITS = {
  desktop: { file: 100 * MB, total: 300 * MB },
  phone: { file: 50 * MB, total: Infinity },
};

/** @returns {string[]} warnings for the files currently loaded */
export function sizeWarnings(files, device) {
  const limit = LIMITS[device];
  const warnings = files
    .filter((file) => file.size > limit.file)
    .map((file) => `${file.name} is over ${limit.file / MB} MB. Export may be slow or fail.`);
  if (files.reduce((sum, file) => sum + file.size, 0) > limit.total) {
    warnings.push(`Your files total over ${limit.total / MB} MB. Export may be slow or fail.`);
  }
  return warnings;
}
