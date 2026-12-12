export const site = {
  name: 'Sunit',
  title: 'Learning & curious experiments',
  url: 'https://sunitdev.github.io',
  repository: 'sunitdev/sunitdev.github.io',
  branch: 'main',
} as const;

/** Opens a published notebook from this site's GitHub repository in Google Colab. */
export function colabUrl(notebook: string): string {
  const path = notebook.split('/').map(encodeURIComponent).join('/');
  return `https://colab.research.google.com/github/${site.repository}/blob/${site.branch}/notebooks/${path}`;
}
