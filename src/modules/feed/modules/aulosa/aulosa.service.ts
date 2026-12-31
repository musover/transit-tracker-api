import { BBox } from "geojson";
import { DeepReadonly } from "ts-essentials";
import { RegisterFeedProvider } from "../../decorators/feed-provider.decorator";
import { FeedContext, FeedProvider, RouteAtStop, Stop, StopRoute, SyncOptions, TripStop } from "../../interfaces/feed-provider.interface";
import { AulosaConfig, AulosaConfigSchema } from "./config";
import { FEED_CONTEXT } from "../../feed-context";
import { Inject } from "@nestjs/common";
import { FeedCacheService } from "../feed-cache/feed-cache.service";
import { AulosaApiClient, aulosaLineIdToHeadsign, aulosaLineIdToName, rgbaToHex } from "./api-client";
import { DateTimeService } from "src/modules/datetime/datetime.service";
import { PinoLogger } from "nestjs-pino";
import { StopNotFoundError } from "../../feed.errors";
import ms from "ms";

@RegisterFeedProvider("aulosa")
export class AulosaService implements FeedProvider {
    constructor(
        @Inject(FEED_CONTEXT) { feedCode }: FeedContext<AulosaConfig>,
        private readonly cache: FeedCacheService,
        private readonly apiClient: AulosaApiClient,
        private readonly dateTime: DateTimeService,
        private readonly logger: PinoLogger,
      ) {
        this.logger.setContext(`${AulosaService.name}[${feedCode}]`)
      }

    static validateConfig(config: unknown): AulosaConfig {
        return AulosaConfigSchema.parse(config);
    }

    async healthCheck(): Promise<void> {
        await this.apiClient.stops();
    }
    async getUpcomingTripsForRoutesAtStops(routes: RouteAtStop[]): Promise<TripStop[]> {
        const stops = await this.apiClient.stops();
        const lines = await this.apiClient.lines();

        const lineIds = routes.map(x => Number.parseInt(x.routeId.split("_")[0]));

        const tripStops: TripStop[] = [];

        for(const route of routes){
            const routeId = route.routeId;
            const lineId = Number.parseInt(route.routeId.split("_")[0]);

            const line = lines.result.lines.find(x => x.id === lineId);

            if (!line) {
                continue;
            }

            const stop = stops.result.stops.find(x => x.id.toString() === route.stopId);

            if (!stop) {
                continue;
            }

            const headsign = aulosaLineIdToHeadsign(routeId);
            const arrivals = await this.apiClient.arrivalsForStopAndLines(Number.parseInt(route.stopId), lineIds);

            const filtered_arrivals = arrivals.result.arrivals.filter(
                x => x.lineRef.toString() === lineId.toString()
            );

            for(let arrival of filtered_arrivals) {
                const tripId = `${route.routeId}_${arrival.vehicleRef}`;
                const tripStop = {
                    tripId: `${route.routeId}_${arrival.vehicleRef}`,
                    stopId: route.stopId,
                    routeId: route.routeId,
                    routeName: aulosaLineIdToName(line.id),
                    routeColor: rgbaToHex(line.name),
                    stopName: stop.name,
                    headsign: headsign,
                    directionId: (arrival.directionRef || arrival.journeyCode),
                    arrivalTime: new Date(arrival.expectedArrivalTime),
                    departureTime: new Date(arrival.expectedDepartureTime),  // the API does not provide departure times, but declares the field regardless,
                    vehicle: arrival.vehicleRef, // this means nothing, but the real one (license plate numbers) requires an additional API call that I'm too lazy to implement
                    isRealtime: true                    
                } as TripStop;

                if(!tripStops.find(x => x.tripId === tripId)) {
                    tripStops.push(tripStop);
                }
            }
        }

        return tripStops;
    }

    async listStops?(): Promise<ReadonlyArray<DeepReadonly<Stop>>> {
        const stops = await this.apiClient.stops();
        return stops.result.stops.map(x => ({
            stopId: x.id.toString(),
            stopCode: null,
            name: x.name,
            lat: x.lat,
            lon: x.lng
        } as Stop));
    }

    async getStop(stopId: string): Promise<DeepReadonly<Stop>> {
        return this.cache.cached(`stop-${stopId}`,
            async () => {
                const stops = await this.apiClient.stops();
                const result = stops.result.stops.find(x => x.id.toString() === stopId);
                if(!result) {
                    throw new StopNotFoundError(stopId);
                }

                return {
                    stopId: result.id.toString(),
                    stopCode: null,
                    name: result.name,
                    lat: result.lat,
                    lon: result.lng
                } as Stop;
            },
            ms("24h"),
        );
        
    }

    async getRoutesForStop(stopId: string): Promise<ReadonlyArray<DeepReadonly<StopRoute>>> {
        return this.cache.cached(
            `routesForStop-${stopId}`,
            async () => {
                const lines = await this.apiClient.lines();
                const stops = await this.apiClient.stops();

                const stop = stops.result.stops.find(x => x.id.toString() === stopId);
                if(!stop) {
                    throw new StopNotFoundError(stopId);
                }

                const actual_lines = stop.lines; // numeric IDs

                const resultArray: StopRoute[] = [];

                for(let line of lines.result.lines) {
                    if(!actual_lines.includes(line.id)) {
                        continue;
                    }
                    const name = aulosaLineIdToName(line.id);
                    const asc = line.stops.asc.find(x => x.id.toString() === stopId);
                    const desc = line.stops.desc.find(x => x.id.toString() === stopId);
                    let routeId = line.id.toString();
                    if (asc !== undefined) {
                        routeId = `${line.id}_asc`;
                    } else if (desc !== undefined) {
                        routeId = `${line.id}_desc`;
                    } else if (line.id === 7 && !asc && !desc) {
                        routeId = "7_asc"; // Half of the stops are missing in line 7.
                    }

                    const headsign = aulosaLineIdToHeadsign(routeId);
                    const color = rgbaToHex(line.color);

                    resultArray.push({
                        routeId: routeId,
                        name: name,
                        color: color,
                        headsigns: [headsign]
                    } as StopRoute);
                }

                return resultArray;
            },
            ms("1h")
        );
        
    }
    async getStopsInArea(bbox: BBox): Promise<ReadonlyArray<DeepReadonly<Stop>>> {
        const minLat = bbox[1];
        const maxLat = bbox[3];
        const minLon = bbox[0];
        const maxLon = bbox[2];

        const stops = await this.apiClient.stops();

        const filtered_stops = stops.result.stops.filter(
            x => x.lat >= minLat && x.lat <= maxLat && x.lng >= minLon && x.lng <= maxLon
        );

        return filtered_stops.map( x => ({
            stopId: x.id.toString(),
            stopCode: null,
            name: x.name,
            lat: x.lat,
            lon: x.lng
        } as Stop));
    }
    async getAgencyBounds?(): Promise<DeepReadonly<BBox>> {
        const stops = await this.apiClient.stops();
        
        let minLat = 0.0;
        let minLon = 0.0;
        let maxLat = 0.0;
        let maxLon = 0.0;

        for(const stop of stops.result.stops) {
            if(stop.lat < minLat || minLat === 0.0) {
                minLat = stop.lat;
            }

            if(stop.lat > maxLat || maxLat === 0.0) {
                maxLat = stop.lat;
            }

            if(stop.lng < minLon || minLon == 0.0) {
                minLon = stop.lng;
            }

            if(stop.lng > maxLon || maxLon == 0.0) {
                maxLon = stop.lng;
            }

        }

        return [minLon, minLat, maxLon, maxLat] as BBox;
    }
}