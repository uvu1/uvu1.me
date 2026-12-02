export const withoutCodeBlocks = (body, replacement = '') => (body ?? '').replace(/```[^]*?```/g, replacement);

export const markdownLinkText = text => text.replace(/!?\[([^\]]*)\]\([^)]+\)/g, '$1');

export function articleSearchText({ title, tags, body }, separator = ' ') {
  return [title, tags.join(' '), body].join(separator);
}
