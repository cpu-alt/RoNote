import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** shadcn/ui : assemble des classes Tailwind, la dernière l'emporte. */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
