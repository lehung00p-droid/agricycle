import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { admin, asUser, createDb, createUser, expectError } from "./harness";

let db: PGlite;
let transporter: string;
let dispatcher: string;
let driver: string;
let outsider: string;
let hubOwner: string;
let sysAdmin: string;
let carrierId: string;
let vehicleId: string;
let hubId: string;

beforeAll(async () => {
  db = await createDb();
  transporter = await createUser(db, "buyer", "P4 Transporter");
  dispatcher = await createUser(db, "buyer", "P4 Dispatcher");
  driver = await createUser(db, "buyer", "P4 Driver");
  outsider = await createUser(db, "buyer", "P4 Outsider");
  hubOwner = await createUser(db, "farmer", "P4 Hub Owner");
  sysAdmin = await createUser(db, "buyer", "P4 Admin");
  await admin(db, "update public.users set role='admin' where id=$1", [sysAdmin]);
});

afterAll(async () => {
  await db.close();
});

describe("Phase 4 SQL — Carriers, Hubs, Capacity, Dispatch & Idempotent POD", () => {
  it("QA-04-01: creates carrier, assigns dispatcher/driver, registers 2000kg/10m3 vehicle, verifies via admin", async () => {
    carrierId = (
      await asUser<{ id: string }>(
        db,
        transporter,
        "select public.create_carrier_profile('HTX Vận tải Cam Lâm', array['Khánh Hòa'], array['rom-ra'], '06:00-18:00', null) as id"
      )
    )[0].id;

    await asUser(db, transporter, "select public.add_carrier_member($1, $2, 'dispatcher', null)", [carrierId, dispatcher]);
    await asUser(db, dispatcher, "select public.add_carrier_member($1, $2, 'driver', 'B2-001')", [carrierId, driver]);

    // Outsider cannot add members or register vehicles
    await expectError(
      asUser(db, outsider, "select public.add_carrier_member($1, $2, 'driver', null)", [carrierId, outsider]),
      /FORBIDDEN/
    );

    vehicleId = (
      await asUser<{ id: string }>(
        db,
        dispatcher,
        "select public.register_carrier_vehicle($1, '79C-12345', 'truck_2_5t', 2000, 10, array['rom-ra']) as id",
        [carrierId]
      )
    )[0].id;

    // Non-admin cannot verify carrier
    await expectError(
      asUser(db, transporter, "select public.admin_verify_carrier($1, 'verified', 'self')", [carrierId]),
      /FORBIDDEN/
    );

    await asUser(db, sysAdmin, "select public.admin_verify_carrier($1, 'verified', 'Đã kiểm tra giấy phép')", [carrierId]);
    const rows = await admin<{ verification_status: string }>(
      db,
      "select verification_status from public.carriers where id=$1",
      [carrierId]
    );
    expect(rows[0].verification_status).toBe("verified");
  });

  it("QA-04-02: enforces hub 5000kg capacity, ledger immutability and appointment window", async () => {
    hubId = (
      await admin<{ id: string }>(
        db,
        "insert into public.collection_hubs (created_by, name, region, area_lat, area_lng, capacity_tons, capacity_kg, hub_status, verified) values ($1, 'Kho Cam Lâm P4', 'Khánh Hòa', 12.1, 109.1, 5, 5000, 'active', true) returning id",
        [hubOwner]
      )
    )[0].id;

    // In 3000 -> 3000
    const b1 = await asUser<{ bal: string }>(
      db,
      hubOwner,
      "select public.record_hub_stock_movement($1, 'in', 3000, null, 'AGC-20270104-AAAAAA', 'Nhập lô 1') as bal",
      [hubId]
    );
    expect(Number(b1[0].bal)).toBe(3000);

    // Out 1000 -> 2000
    const b2 = await asUser<{ bal: string }>(
      db,
      hubOwner,
      "select public.record_hub_stock_movement($1, 'out', 1000, null, null, 'Xuất cho trại nấm') as bal",
      [hubId]
    );
    expect(Number(b2[0].bal)).toBe(2000);

    // In 4000 when stock=2000 / cap=5000 -> rejected
    await expectError(
      asUser(db, hubOwner, "select public.record_hub_stock_movement($1, 'in', 4000, null, null, 'Quá tải')", [hubId]),
      /HUB_CAPACITY_EXCEEDED/
    );

    // Out 3000 when stock=2000 -> rejected
    await expectError(
      asUser(db, hubOwner, "select public.record_hub_stock_movement($1, 'out', 3000, null, null, 'Thiếu tồn')", [hubId]),
      /HUB_STOCK_INSUFFICIENT/
    );

    // Outsider cannot move stock
    await expectError(
      asUser(db, outsider, "select public.record_hub_stock_movement($1, 'in', 100, null, null, 'x')", [hubId]),
      /FORBIDDEN/
    );

    // Ledger immutable
    await expectError(admin(db, "delete from public.hub_inventory_ledger where hub_id=$1", [hubId]), /CUSTODY_IMMUTABLE/);

    // Appointments: reject inverted window, accept valid
    await expectError(
      asUser(
        db,
        outsider,
        "select public.book_hub_appointment($1, 'dropoff', 500, '2027-02-01T10:00:00Z', '2027-02-01T09:00:00Z', 'Sai giờ')",
        [hubId]
      ),
      /INVALID_DELIVERY_WINDOW/
    );
    const appt = await asUser<{ id: string }>(
      db,
      outsider,
      "select public.book_hub_appointment($1, 'dropoff', 500, '2027-02-01T08:00:00Z', '2027-02-01T10:00:00Z', 'Giao rơm') as id",
      [hubId]
    );
    expect(appt[0].id).toBeTruthy();
  });

  it("QA-04-06 & QA-04-07: blocks overweight/overvolume/bad window, isolates trip RLS, records idempotent POD", async () => {
    const quoteId = (
      await asUser<{ id: string }>(
        db,
        dispatcher,
        "select public.create_freight_quote($1, null, 'truck_2_5t', 25, 'road_route', 'osrm', 1200, 8, 1, 280000, 400000, 50000, 30000, 0, 'Test quote', now() + interval '2 days') as id",
        [carrierId]
      )
    )[0].id;

    // Reject overweight (2500 > 2000)
    await expectError(
      asUser(
        db,
        dispatcher,
        "select * from public.dispatch_trip($1, $2, $3, 'Cam Lâm', 'Thôn 1', 'Nha Trang', 2500, 8, 25, 'road_provider', now() + interval '1 hour', now() + interval '5 hours', null, $4, $5)",
        [carrierId, vehicleId, driver, hubId, quoteId]
      ),
      /VEHICLE_OVERWEIGHT/
    );

    // Reject overvolume (12 > 10 m3)
    await expectError(
      asUser(
        db,
        dispatcher,
        "select * from public.dispatch_trip($1, $2, $3, 'Cam Lâm', 'Thôn 1', 'Nha Trang', 1200, 12, 25, 'road_provider', now() + interval '1 hour', now() + interval '5 hours', null, $4, $5)",
        [carrierId, vehicleId, driver, hubId, quoteId]
      ),
      /VEHICLE_OVERVOLUME/
    );

    // Reject impossible delivery window
    await expectError(
      asUser(
        db,
        dispatcher,
        "select * from public.dispatch_trip($1, $2, $3, 'Cam Lâm', 'Thôn 1', 'Nha Trang', 1200, 8, 25, 'road_provider', now() + interval '5 hours', now() + interval '1 hour', null, $4, $5)",
        [carrierId, vehicleId, driver, hubId, quoteId]
      ),
      /INVALID_DELIVERY_WINDOW/
    );

    // Valid dispatch
    const dispatched = await asUser<{ id: string; trip_code: string }>(
      db,
      dispatcher,
      "select * from public.dispatch_trip($1, $2, $3, 'Cam Lâm', 'Số 10 đường riêng tư', 'Nha Trang', 1200, 8, 25, 'road_provider', now() + interval '1 hour', now() + interval '5 hours', null, $4, $5)",
      [carrierId, vehicleId, driver, hubId, quoteId]
    );
    const tripId = dispatched[0].id;
    expect(dispatched[0].trip_code).toMatch(/^TRP-/);

    // Outsider cannot read trip (private pickup address protected!)
    const outsiderRead = await asUser(db, outsider, "select id, pickup_private_address from public.logistics_trips where id=$1", [tripId]);
    expect(outsiderRead.length).toBe(0);

    // Assigned driver CAN read and update status
    await asUser(db, driver, "select public.update_trip_status($1, 'pickup', 'Cam Lâm', 'Đã nhận hàng', null)", [tripId]);
    await asUser(db, driver, "select public.update_trip_status($1, 'in_transit', 'QL1A', 'Đang chạy', null)", [tripId]);

    // Record partial POD with idempotency key; retry returns SAME id and creates NO duplicate
    const p1 = (
      await asUser<{ id: string }>(
        db,
        driver,
        "select public.record_trip_pod($1, 'pod-retry-key-001', 1150, 1100, 50, 27.4, 'odometer_verified', 'photo://pod1', 'AGC-20270104-AAAAAA', 'Giao thiếu 100kg') as id",
        [tripId]
      )
    )[0].id;
    const p2 = (
      await asUser<{ id: string }>(
        db,
        driver,
        "select public.record_trip_pod($1, 'pod-retry-key-001', 1150, 1100, 50, 27.4, 'odometer_verified', 'photo://pod1', 'AGC-20270104-AAAAAA', 'Retry') as id",
        [tripId]
      )
    )[0].id;
    expect(p2).toBe(p1);

    const podCount = await admin<{ c: string }>(db, "select count(*)::text as c from public.trip_pod_proofs where trip_id=$1", [tripId]);
    expect(Number(podCount[0].c)).toBe(1);

    const tripRow = await admin<{ status: string; actual_distance_km: string; distance_source: string; actual_weight_kg: string }>(
      db,
      "select status, actual_distance_km, distance_source, actual_weight_kg from public.logistics_trips where id=$1",
      [tripId]
    );
    expect(tripRow[0].status).toBe("partial_delivered");
    expect(Number(tripRow[0].actual_distance_km)).toBe(27.4);
    expect(tripRow[0].distance_source).toBe("odometer_verified");
    expect(Number(tripRow[0].actual_weight_kg)).toBe(1100);
  });
});
