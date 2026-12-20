import { createApiClient, type ApiClient } from "./client";
import { getAuthHeaderName, getAuthToken, getRequestBaseUrl } from "./runtime";

/** Response shape of the proxy's `/basalt/status` endpoint (fork feature). */
export interface BasaltStatus {
  model: string | null;
  loaded: boolean;
  loading: boolean;
  asleep: boolean;
  engine: string | null;
  service: string;
  error: string | null;
}

/**
 * Client for the Basalt engine status endpoint. Errors are swallowed on
 * purpose: the chat header chip polls this in the background and must never
 * surface error toasts when Basalt is briefly unreachable.
 */
const client: ApiClient = createApiClient({
  getBaseUrl: getRequestBaseUrl,
  getAuthHeaderName,
  onError: () => {},
});

export const fetchBasaltStatus = (signal?: AbortSignal): Promise<BasaltStatus> =>
  client.get<BasaltStatus>("/basalt/status", { accessToken: getAuthToken(), signal });
