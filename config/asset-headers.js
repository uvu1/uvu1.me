export const assetHeadersPath = '_headers';
export const isPreviewBuild = () => process.env.SITE_PREVIEW === '1';
export const indexingDisabled = { 'X-Robots-Tag': 'noindex, nofollow' };

export function assetHeaders(headers) {
  return ['/*', ...Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`), ''].join('\n');
}
