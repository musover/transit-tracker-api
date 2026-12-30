import { Module } from "@nestjs/common"
import { DateTimeModule } from "src/modules/datetime/datetime.module"
import { FeedCacheModule } from "../feed-cache/feed-cache.module"
import { aulosaApiClientProvider } from "./api-client.provider"
import { AulosaService } from "./aulosa.service"

@Module({
  imports: [FeedCacheModule, DateTimeModule],
  providers: [aulosaApiClientProvider, AulosaService],
  exports: [AulosaService],
})
export class AulosaModule {}
