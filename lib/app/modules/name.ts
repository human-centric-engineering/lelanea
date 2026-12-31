/**
 * What a module is called, for a sentence that names one (t-207): the name its
 * row registered at boot and after every journey edit, or one spelled from the
 * slug when that could not be read. No database read.
 */

import { fallbackModuleName } from '@/lib/app/modules/definitions';
import { getRegisteredModule } from '@/lib/framework/modules/registry';

export function moduleNameFor(slug: string): string {
  return getRegisteredModule(slug)?.name ?? fallbackModuleName(slug);
}
