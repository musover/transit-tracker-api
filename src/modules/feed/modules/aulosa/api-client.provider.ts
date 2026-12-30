import { FactoryProvider } from "@nestjs/common"
import { FEED_CONTEXT } from "../../feed-context"
import type { FeedContext } from "../../interfaces/feed-provider.interface"
import { AulosaApiClient } from "./api-client"
import { AulosaConfig } from "./config"

export const aulosaApiClientProvider: FactoryProvider<AulosaApiClient> = {
  provide: AulosaApiClient,
  inject: [FEED_CONTEXT],
  useFactory: ({ config }: FeedContext<AulosaConfig>) =>
    new AulosaApiClient(config.baseUrl),
}
