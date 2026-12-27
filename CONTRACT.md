# SHARED API CONTRACT v1 (identical in the server and client prompts)

Save this section unchanged as `CONTRACT.md` in the repo root. It is the only source of truth.
If code and contract disagree, change the code. If the contract seems wrong or incomplete, STOP and ask; do not invent endpoints, fields or enum values.

### Basics
- Base URL: `${NEXT_PUBLIC_API_URL}/api/v1` (the env value has no trailing slash and no `/api/v1`).
- Success: `{ success:true, message, data }`. Failure: `{ success:false, message, error? }`.
- Auth: `Authorization: Bearer <JWT>`. No cookies are used. JWT lives 1 day.
- Lists marked PAGE return `data = { items:[], pagination:{ page,limit,total,totalPages,hasNext,hasPrev } }`. Query `page` (default 1), `limit` (default 12, max 50).
- IDs are `_id` strings.

### Enums
- role: `user | seller | admin`
- sellerStatus: `none | pending | approved | rejected`
- listing.status: `pending | approved | rejected | sold` (legacy `active` is migrated to `approved`)
- condition: `new | like-new | used | refurbished` (send these values, never display labels)
- order.status: `pending | confirmed | shipped | delivered | cancelled | refunded`
- order.paymentStatus: `unpaid | paid | failed | refunded`
- payment.status: `pending | paid | failed | refunded`

### Objects
- User: `{_id,name,email,image,role,sellerStatus,isBanned,phone,shippingAddress,businessName,businessDescription}`
- Listing: `{_id,title,description,images:string[],price,categoryId:{_id,name},sellerId:{_id,name,businessName},condition,location,status,isFeatured,views,createdAt}`
- Order: `{_id,buyerId:{_id,name,email},sellerId:{_id,name,businessName},listingId:{_id,title,price,images},amount,status,paymentStatus,shippingAddress,createdAt}`
- shippingAddress: `{fullName(2-120), phone(6-30), addressLine(5-300), city(2-100), postalCode?, country="Bangladesh"}`

### Order rules
- `pending -> confirmed` happens ONLY after server-side payment verification. Nobody sets it by PATCH.
- unpaid `pending -> cancelled`: order's buyer, order's seller, or admin. The listing returns to `approved`.
- `confirmed -> shipped`: order's seller.
- `shipped -> delivered`: order's buyer or seller.
- Paid orders cannot be cancelled by PATCH. Only admin refund (`refunded`, listing returns to `approved`).
- Buyer/seller permission depends on `buyerId` / `sellerId`, not on the user's role (a seller can also buy).

### Endpoints
Auth
- `POST /auth/register` `{name,email,password,intent:"buy"|"sell",image?(https URL),businessName?,businessDescription?,phone?}` -> 201 `{user,token}`. intent=sell creates role=seller, sellerStatus=pending AND a pending seller application.
- `POST /auth/login` `{email,password}` -> `{user,token}`
- `GET /auth/me` -> `{user}`

Categories
- `GET /categories?isActive=` -> `Category[]` `{_id,name,description,image,isActive}`
- `POST /categories`, `PATCH /categories/:id`, `DELETE /categories/:id` (admin) body `{name,description?,image?,isActive?}`

Listings
- `GET /listings?search&categoryId&sellerId&condition&location&minPrice&maxPrice&isFeatured=true|false&sort=newest|oldest|price_asc|price_desc|popular&page&limit` PAGE (approved only)
- `GET /listings/:id` optional auth -> Listing. Non-approved listings are visible to the owner, admin, and a buyer who has an order for it.
- `GET /listings/mine?status&sort&page&limit` (approved seller) PAGE
- `GET /listings/admin/all?status&search&sort&page&limit` (admin) PAGE, category and seller populated
- `POST /listings` (approved seller) `{title(3-200),description(10-5000),price(>0),categoryId,condition,location(2-150),images:[1..10 https URLs]}`
- `PATCH /listings/:id` (owner) any of the POST fields, never `status`. Result status = pending. 409 if the listing is sold or has an open order.
- `DELETE /listings/:id` (owner or admin)
- `PATCH /listings/:id/approve`, `PATCH /listings/:id/reject` (admin, no body)
- `PATCH /listings/:id/feature` (admin) `{isFeatured:boolean}`

Orders
- `POST /orders` `{listingId,shippingAddress}` -> 201 Order (ids not populated)
- `GET /orders/mine`, `GET /orders/seller`, `GET /orders/admin/all` with `?status&paymentStatus&search&page&limit` PAGE (admin also `dateFrom,dateTo`)
- `GET /orders/:id` (buyer, seller of the order, admin) -> Order
- `PATCH /orders/:id/status` `{status:"cancelled"|"shipped"|"delivered"}` -> Order

Payments (SSLCommerz only in the UI)
- `POST /payments/sslcommerz/initiate` `{orderId}` -> 201 `{payment,transactionId,gateway:"sslcommerz",sslcommerzMode,gatewayUrl}`. Retrying supersedes an older pending attempt.
- Gateway -> server (public, form-encoded POST): `/payments/sslcommerz/success`, `/fail`, `/cancel`, `/ipn`
- success/fail/cancel then answer `303` to `${CLIENT_URL}/payment/{success|fail|cancel}?orderId=<id>`
- `GET /payments/mine`, `/payments/seller`, `/payments/admin/all` `?status&method&page&limit` PAGE `{_id,orderId:{_id,amount,status,paymentStatus,buyerId?,sellerId?,listingId?},transactionId,amount,method,status,createdAt}`
- `POST /payments/:id/refund` (admin)

Reviews
- `POST /reviews` `{orderId,rating(1-5),comment?}` (buyer, order delivered AND paid)
- `GET /reviews/mine`, `GET /reviews/listing/:listingId`, `GET /reviews/admin/all` PAGE
- `GET /reviews/recent?limit=6` public -> `{items:[{_id,rating,comment,reviewerId:{name},listingId:{title}}]}`
- `DELETE /reviews/admin/:id` (admin)

Seller applications
- `POST /seller-applications` `{businessName(2-150),businessDescription(20-2000),nidOrDocument(4-500, document number or https URL)}`. Applicant keeps role=user (registered sellers keep role=seller), sellerStatus=pending.
- `GET /seller-applications/mine` -> application or `null`
- `GET /seller-applications?status&page&limit` (admin) PAGE, `userId:{_id,name,email}`
- `PATCH /seller-applications/:id/approve|reject` (admin). approve: role=seller, approved. reject: role=user, rejected.

Users
- `GET /users/me/profile` -> User; `PATCH /users/me/profile` `{name?,phone?,shippingAddress?,avatar?(https URL, omit if empty),businessName?,businessDescription?}`
- `GET /users/me/wishlist` -> `{items:Listing[]}`; `POST /users/me/wishlist` `{listingId}`; `DELETE /users/me/wishlist/:listingId`
- admin: `GET /users?search&role&sellerStatus&isBanned&page&limit` PAGE; `GET /users/:id`; `PATCH /users/:id/ban` `{isBanned}`; `PATCH /users/:id/promote-seller`

Notifications
- `GET /notifications?isRead&page&limit` -> `{items:[{_id,type,title,body,entityId,isRead,createdAt}],unreadCount,pagination}`
- type: `order` (entityId=orderId), `payment` (paymentId), `listing` (listingId), `seller_application`, `review`, `message`, `system`
- `PATCH /notifications/read-all`, `PATCH /notifications/:id/read`

Analytics
- `GET /analytics/admin/overview` -> `{users,sellers,listings,orders (count maps), revenue:{totalRevenue,paidOrders}, sellerApplications, topSellers, topCategories:[{categoryId,name,count}], recentOrders, monthlyListingTrend, monthlyOrderTrend, monthlySellerApplicationTrend:[{_id:"YYYY-MM",count}], monthlyRevenueTrend:[{_id:"YYYY-MM",revenue,orders}]}`
- `GET /analytics/seller/overview` -> `{listings,orders (count maps), revenue:{totalRevenue,paidOrders}, reviews:{averageRating,count}, monthlyRevenue:[{_id,revenue,orders}], recentOrders:Order[]}`
- `GET /analytics/user/overview` -> `{totalOrders,totalSpent,wishlistCount,recentOrders,recentReviews}`

AI
- `POST /ai/ask` `{question(3-1000), listingId?, history?:[{role:"user"|"assistant",text}] (max 10)}` -> `{answer, listings:Listing[] (max 5, real approved listings)}`

### Env names
- Server: `PORT, NODE_ENV, CLIENT_URL (no trailing slash), BETTER_AUTH_URL (public server URL; used for gateway callbacks), DATABASE_URL, BETTER_AUTH_SECRET, JWT_SECRET, DEMO_ADMIN_EMAIL, DEMO_ADMIN_PASSWORD, SSLCOMMERZ_MODE, SSLCOMMERZ_STORE_ID, SSLCOMMERZ_STORE_PASS, GEMINI_API_KEY`
- Client: `NEXT_PUBLIC_API_URL, DEMO_ADMIN_EMAIL, DEMO_ADMIN_PASSWORD`
