export const previewDisplay = (index: number) =>
  index === 0 ? 'flex' : index === 1 ? 'hidden sm:flex' : index === 2 ? 'hidden lg:flex' : 'hidden';

export const moreDisplay = (count: number) =>
  count > 3 ? 'flex' : count === 3 ? 'flex lg:hidden' : count === 2 ? 'flex sm:hidden' : null;
