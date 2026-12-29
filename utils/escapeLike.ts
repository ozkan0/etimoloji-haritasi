// postgrest reads * as % in like filters, so it is escaped together with the sql wildcards
export const escapeLike = (text: string): string => text.replace(/[\\%_*]/g, '\\$&');
