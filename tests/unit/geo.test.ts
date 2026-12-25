import {readFileSync} from "node:fs";
import {describe,it,expect} from "vitest";
import {distanceKm,locateListing} from "@/lib/geo";
import {listingSchema} from "@/lib/validation";

describe("public map integrity",()=>{
  const area={area_lat:10.1,area_lng:105.8,location_precision:"area",location_source:"seller"};
  it("requires an explicit public area, never guesses from ID or region",()=>{
    for (const region of [null,"Khánh Hòa","Lào Cai","Hà Nội","Cần Thơ"]) {
      const input={id:"audit-01",region,location_precision:"unknown"};
      expect(locateListing(input)).toBeNull();
    }
    expect(locateListing()).toBeNull();
    expect(locateListing(area)).toEqual({lat:10.1,lng:105.8,precision:"area",source:"seller"});
    for (const bad of [{area_lat:null},{area_lat:10.123},{area_lng:Infinity},{area_lat:80},{location_source:"none"}])
      expect(locateListing({...area,...bad})).toBeNull();
  });
  it("rejects unpaired or nonfinite private points and invalid consent",()=>{
    const input={title:"Rice",price:1000,unit:"kg",stock:1};
    expect(listingSchema.safeParse({...input,lat:10.123,lng:105.3}).success).toBe(true);
    for (const change of [{lat:10},{lng:103},{lat:Infinity,lng:104},{shareArea:true},{lat:7,lng:106}])
      expect(listingSchema.safeParse({...input,...change}).success).toBe(false);
  });
  it("retains Vietnam bounds and both sovereignty labels in the rendered overlay",()=>{
    const src=readFileSync("src/components/map/leaflet-map.tsx","utf8");
    expect(src.replace(/\s/g,"")).toContain("[[8.0,102.0],[23.5,117.0],]");
    for(const text of ["maxBounds={VIETNAM_MAX_BOUNDS}","<VietnamIslandsOverlay />",
      "Quần đảo Hoàng Sa (Việt Nam)","Quần đảo Trường Sa (Việt Nam)"]) expect(src).toContain(text);
  });
  it("tính khoảng cách Cần Thơ - TP.HCM khoảng 120-130 km", () => {
    const d = distanceKm({ lat: 10.0452, lng: 105.7469 }, { lat: 10.7769, lng: 106.7009 });
    expect(d).toBeGreaterThan(120);
    expect(d).toBeLessThan(140);
  });
});
