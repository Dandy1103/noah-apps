export interface SystemsOperationSuccess {
  success: true;
}

export interface SystemsOperationFailure {
  success: false;
  message: string;
}

export type SystemsOperationResult = SystemsOperationSuccess | SystemsOperationFailure;
