import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/** Joins class names, the last of two that say the same thing winning: shadcn/ui's helper. */
export function cn(...classes: ClassValue[]): string {
  return twMerge(clsx(classes));
}
