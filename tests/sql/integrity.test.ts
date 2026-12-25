import { it, expect, beforeAll, afterAll } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createDb, asUser, admin, createUser, expectError, ADDRESS } from "./harness";

let db: PGlite, seller: string, buyer: string, listing: string;
const fields = {title:"Trấu vườn", unit:"kg", price:500, stock:5, status:"active"};
beforeAll(async () => {
  db = await createDb();
  seller = await createUser(db,"farmer","Seller");
  buyer = await createUser(db,"buyer","Buyer");
  listing = (await admin<{id:string}>(db,
    "insert into public.listings(farmer_id,title,unit,price,stock) values ($1,'Trấu','kg',500,5) returning id",[seller]))[0].id;
});
afterAll(async () => { await db?.close(); });
const version = async () => (await admin<{v:string}>(db,
  "select updated_at::text v from public.listings where id=$1",[listing]))[0].v;
const edit = (uid:string, expected:string, path:string) => asUser(db,uid,
  "select public.edit_listing($1,$2,$3,array[$4])", [listing, expected, JSON.stringify(fields), path]);
const place = async (uid:string) => (await asUser<{id:string}>(db,uid,
  "select public.place_order($1,$2) id",[JSON.stringify([{listing_id:listing,quantity:1}]),JSON.stringify(ADDRESS)]))[0].id;

it("only the seller can commit a current stock and gallery edit", async () => {
  const expected = await version();
  await expectError(edit(buyer,expected,buyer+"/a.jpg"), /FORBIDDEN/);
  await expectError(edit(seller,expected,buyer+"/a.jpg"), /INVALID_IMAGES/);
  await expectError(asUser(db,seller,"update public.listings set stock=10 where id=$1",[listing]), /permission denied/);
  await edit(seller,expected,seller+"/a.jpg");
  expect(await admin(db,"select path from public.listing_images where listing_id=$1",[listing]))
    .toEqual([{path:seller+"/a.jpg"}]);
});

it("rejects the stale form after a sale and preserves the decremented stock", async () => {
  const expected = await version();
  const id = await place(buyer);
  await expectError(edit(seller,expected,seller+"/b.jpg"), /STALE_LISTING/);
  expect(await admin(db,"select stock from public.listings where id=$1",[listing])).toEqual([{stock:4}]);
  await asUser(db,buyer,"select public.cancel_order($1)",[id]);
});

it("redacts closed order contacts on owner request, never a pending order", async () => {
  const user = await createUser(db,"buyer","Erase");
  const id = await place(user);
  await expectError(asUser(db,user,"select public.anonymize_my_account()"),/HAS_OPEN_ORDERS/);
  await asUser(db,user,"select public.cancel_order($1)",[id]);
  await asUser(db,user,"select public.anonymize_my_account()");
  expect(await admin(db,"select full_name,phone,address,note,status from public.orders where id=$1",[id]))
    .toEqual([{full_name:null,phone:null,address:null,note:null,status:"cancelled"}]);
  expect(await asUser(db,user,"select id from public.orders")).toEqual([]);
  await expectError(place(user),/ACCOUNT_LOCKED/);
});

it("does not unblock a separately moderated listing", async () => {
  const mod = await createUser(db,"buyer","Mod");
  await admin(db,"update public.users set role='admin' where id=$1",[mod]);
  await admin(db,"update public.listings set status='blocked' where id=$1",[listing]);
  for (const lock of [true,false]) {
    await asUser(db,mod,"select public.admin_set_user_locked($1,$2)",[seller,lock]);
  }
  expect(await admin(db,"select status from public.listings where id=$1",[listing])).toEqual([{status:"blocked"}]);
});

it("keeps exact seller points private, supports consent and withdraws public areas atomically",async()=>{
  const owner=await createUser(db,"farmer","Geo owner");
  const stranger=await createUser(db,"farmer","Geo stranger");
  const payload={...fields,region:"Lào Cai",lat:22.4145,lng:103.9823};
  const id=(await asUser(db,owner,"select create_listing($1,'{}') id",[JSON.stringify(payload)]))[0].id;
  const area=()=>asUser(db,null,"select area_lat,area_lng,location_precision from listings where id=$1",[id]);
  const pickup=(uid:string|null)=>asUser(db,uid,"select lat,lng from pickup_locations where listing_id=$1",[id]);
  const update=async (data:object)=>{
    const stamp=(await admin(db,"select updated_at::text v from listings where id=$1",[id]))[0].v;
    return asUser(db,owner,"select edit_listing($1,$2,$3,'{}')",[id,stamp,JSON.stringify(data)]);
  };
  expect(await pickup(owner)).toEqual([{lat:22.4145,lng:103.9823}]);
  expect(await pickup(stranger)).toEqual([]);
  await expectError(pickup(null),/permission denied/);
  await expectError(asUser(db,null,"select lat,lng from listings"),/permission denied/);
  await expectError(asUser(db,owner,"update listings set area_lat=10 where id=$1",[id]),/permission denied/);
  expect((await area())[0].area_lat).toBeNull();
  await update({...payload,share_area:true});
  expect(await area()).toEqual([{area_lat:"22.4",area_lng:"104.0",location_precision:"area"}]);
  await expectError(update({...payload,lng:null}),/INVALID_PICKUP_LOCATION/);
  expect((await area())[0].area_lat).toBe("22.4");
  await update({...payload,lat:null,lng:null});
  expect(await pickup(owner)).toEqual([]);
  expect((await area())[0].location_precision).toBe("unknown");
});