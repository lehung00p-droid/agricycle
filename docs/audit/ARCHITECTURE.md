# Luồng xử lý

Next.js App Router, React 19, Tailwind 4. Phiên qua middleware và src/lib/auth.ts. Giao diện gọi Server Actions và truy vấn Supabase, SQL thực hiện nghiệp vụ đơn và ghi sổ. Dịch vụ bên ngoài tách khỏi đợt thử này.

```mermaid
flowchart LR
 F[farmer/create] --> A[farmer/actions.ts] --> L[create_listing] --> DB[(listings)]
 DB --> B[browse] --> C[cart-store] --> D[checkout-form]
 D --> V[validateCart]
 D --> P[placeOrder] --> RPC[place_order] --> T[(orders và order_items)]
 RPC --> DB
 T --> S[farmer/orders] --> H[order_status_history]
 S --> G[carbon_ledger]
 G --> E[carbon và ESG]
```

Điểm cần đồng bộ là V và RPC. Xem A02. Sơ đồ mô tả luồng rút gọn, không thể hiện toàn bộ trigger.
