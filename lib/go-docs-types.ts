export interface GoDocEntry {
  name: string;
  path: string;
  type: string;
}

export interface GoDocType {
  name: string;
  count: number;
}

export interface GoDocIndex {
  entries: GoDocEntry[];
  types: GoDocType[];
}

export interface GoDocMeta {
  name: string;
  slug: string;
  type: string;
  release: string;
  links: {
    home: string;
    code: string;
  };
  mtime: number;
  db_size: number;
}

export type GoDocPages = Record<string, string>;

export interface GoEntriesResponse {
  entries: GoDocEntry[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  types: GoDocType[];
  meta: Pick<GoDocMeta, "name" | "release" | "mtime">;
  stats: {
    entries: number;
    packages: number;
    types: number;
  };
  available: boolean;
}

export interface GoPageResponse {
  pagePath: string;
  fragment: string | null;
  html: string;
  release: string;
}
