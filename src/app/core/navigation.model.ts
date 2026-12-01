export interface DraftLink {
  key: number;
  label: string;
  path: string;
}

export interface DraftSection {
  key: number;
  title: string;
  links: DraftLink[];
}

export interface DraftGroup {
  key: number;
  label: string;
  readonly app: string;
  sections: DraftSection[];
}

export interface NavigationOperationSuccess {
  success: true;
}

export interface NavigationOperationFailure {
  success: false;
  message: string;
}

export type NavigationOperationResult = NavigationOperationSuccess | NavigationOperationFailure;
