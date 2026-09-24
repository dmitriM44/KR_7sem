export interface PingResult {
  message: string;
  timestamp: string;
}

export function ping(): PingResult {
  return {
    message: "pong",
    timestamp: new Date().toISOString(),
  };
}