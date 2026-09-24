export interface DbStatus {
  connected: boolean;
}

export function getDbStatus(): DbStatus {
  return { connected: false };
}