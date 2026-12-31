import { string } from "fast-check";

export interface AulosaStop {
    id: number,
    name: string,
    lat: number,
    lng: number,
    status: number,
    lines: Array<number>
}

export interface AulosaStopListResponse {
    result: {stops: Array<AulosaStop>}
}

export function aulosaLineIdToName(id: number): string {
    switch(id) {
        case 31:
            return "B1";
        case 32:
            return "B2";
        case 33:
            return "B3";
        default:
            return id.toString();
    }
}

export function aulosaLineIdToHeadsign(routeId: string): string{
    // Logroño doesn't believe in headsigns. I'm sorry, and I disagree.
    // By that I mean: We only get the full name, and in the buses, the full name
    // with both endpoints is always shown. Fortunately in the API it's deduplicated somewhat
    switch(routeId) {
        // 1 - LARDERO-HOSPITAL SAN PEDRO
        case "1_asc":
            // Official name, Lardero-Hospital S. Pedro. Where is the asc destination? Lardero! Of Course!
            return "Lardero";
        case "1_desc":
            return "Hospital San Pedro";

        // 2 - YAGÜE-VAREA
        case "2_asc":
            return "Varea";
        case "2_desc":
            return "Yagüe";

        // 3 - EL CAMPILLO-VILLAMEDIANA
        case "3_asc":
            return "Villamediana";
        case "3_desc":
            return "El Campillo";

        // 4 - PALACIO DE CONGRESOS-PRADOVIEJOO (sic)
        case "4_asc":
            return "Pradoviejo";
        case "4_desc":
            return "Palacio de Congresos";  // nobody calls it that IRL

        // 5 - MADRE DE DIOS-VALDEGASTEA
        case "5_asc":
            return "Valdegastea";
        case "5_desc":
            return "Madre de Dios";

        // 6 - CENTRO-EL CORTIJO
        case "6_asc":
            return "El Cortijo";
        case "6_desc":
            return "Centro";

        // 7 - EL ARCO-POLÍGONO CANTABRIA (the stops on this line are wrong in the API)
        case "7_asc":
            return "Polígono Cantabria";
        case "7_desc":
            return "El Arco";

        // 8 - Gone but not forgotten, CENTRO-LA GRAJERA (replaced by M1/2)
        // 9 - PRADOVIEJO-LAS NORIAS
        case "9_asc":
            return "Las Norias";
        case "9_desc":
            return "Pradoviejo";

        // 10 - EL ARCO-HOSPITAL SAN PEDRO
        case "10_asc":
            return "Hospital San Pedro";
        case "10_desc":
            return "El Arco";
        // 11 - CENTRO-HOSPITAL SAN PEDRO
        case "11_asc":
            return "Hospital San Pedro";
        case "11_desc":
            return "Centro";
        // 12 - Gone but not forgotten, MERCADO DE ABASTOS-LA PORTALADA (lasted 6 months)
        // The city council has a weird insistence of storing IDs as integers and replacing Bs with the number 3 (B for Búho [Owl], night busses)
        // B1 - VAREA-LA CAVA
        case "31_asc":
            return "La Cava";
        case "31_desc":
            return "Varea";
        // B2 - EL ARCO-LA ESTRELLA
        case "32_asc":
            return "La Estrella";
        case "32_desc":
            return "El Arco";
        // B3 - LARDERO-EL CAMPILLO 
        case "33_asc":
            return "El Campillo";
        case "33_desc":
            return "Lardero";
    }

    return "undefined";
}

function decToHex(input: number): string {
    return ('00'+input.toString(16)).slice(-2);
}

export function rgbaToHex(input: string): string | null {
    const regex = new RegExp("rgba\\((?<r>\\d+),(?<g>\\d+),(?<b>\\d+),(?:\\d+)\\)");
    const matches = input.match(regex);
    
    if (matches?.groups?.r && matches?.groups?.g && matches?.groups?.b) {
        const r = decToHex(Number.parseInt(matches.groups.r));
        const g = decToHex(Number.parseInt(matches.groups.g));
        const b = decToHex(Number.parseInt(matches.groups.b));

        return (r+g+b).toUpperCase();
    }

    return null;
}

export interface AulosaLineId {
    id: number,
    name: string
}

export interface AulosaPoint {
    lat: number,
    lng: number
}

export interface AulosaLineStop {
    id: number,
    name: string,
    lat: number,
    lng: number,
    status: number,
    onwardShape: Array<AulosaPoint>
}

export interface AulosaLineStopList {
    asc: Array<AulosaLineStop>,
    desc: Array<AulosaLineStop>
}

export interface AulosaLine {
    id: number,
    name: string,
    color: string,
    stops: AulosaLineStopList,
    status: number
}

export interface AulosaLineListResponse {
    result: { lines: Array<AulosaLine> }
}

export interface AulosaArrival {
    lineRef: string,
    directionRef: string,
    journeyCode: string,
    vehicleRef: string,
    stopPointRef: string,
    order: number,
    aimedArrivalTime: string,  // ISO-8601
    expectedArrivalTime: string,
    aimedDepartureTime: string,
    expectedDepartureTime: string,
    arrivalStatus: string,
    departureStatus: string,
    cancellation: boolean,
    predictionInaccurate: boolean,
    delaySeconds: number
}

export interface AulosaArrivalsResponse {
    result: {arrivals: Array<AulosaArrival>}
}

export class AulosaApiClient {
  constructor(readonly baseUrl: string) {}

  public async lines(): Promise<AulosaLineListResponse> {
    const result = await fetch(`${this.baseUrl}linesDiscovery/lines`);
    return (result.json() as Promise<AulosaLineListResponse>);
  }

  public async stops(): Promise<AulosaStopListResponse> {
    const result = await fetch(`${this.baseUrl}linesDiscovery/stops`);
    return result.json() as Promise<AulosaStopListResponse>;
  }

  public async arrivalsForStopAndLines(stopId: number, lineIds: Array<number>) {
    const result = await fetch(`${this.baseUrl}estimatedTimetable/byStop/${encodeURIComponent(stopId)}?` + new URLSearchParams({
        lines: lineIds.map(x => x.toString()),
        previewMinutes: '30'
    }).toString());

    return result.json() as Promise<AulosaArrivalsResponse>;
  }
}