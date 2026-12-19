# StarryWalls Cloud Sync Security Specification

## 1. Data Invariants
1. Every document in `/publicWallpapers/{shareId}` must use a valid URL-safe ID (`^[a-zA-Z0-9_-]+$`, <= 128 chars).
2. `ownerId` must equal `request.auth.uid` on `create` and remain immutable across `update`.
3. Write operations (`create`, `update`, `delete`) require a verified authenticated account (`request.auth != null && request.auth.token.email_verified == true`).
4. `get` on `/publicWallpapers/{shareId}` is publicly accessible so permanent share links (`?wall=<shareId>`) work in any browser without requiring sign-in; `list` queries are strictly restricted to `resource.data.ownerId == request.auth.uid` to prevent scraping all shared wallpapers.
5. `createdAt` and `updatedAt` must equal `request.time`, and `createdAt` is immutable on update.
6. All strings (`title`, `prompt`, `enhancedPrompt`, `deviceId`, `imageDataUrl`) and arrays (`palette <= 5`) have strict type, pattern, enum, and size boundaries well under the 1 MB Firestore limit.

## 2. Adversarial Test Vectors ("Dirty Dozen")
1. **Unauthenticated Write**: Create `/publicWallpapers/sw-test-1` with `request.auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Create with `email_verified: false` -> `PERMISSION_DENIED`.
3. **UID Spoofing**: Create with `ownerId: "victim-uid"` when `auth.uid == "attacker-uid"` -> `PERMISSION_DENIED`.
4. **Ghost / Shadow Field**: Create or update including extra field `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Poisoned Document ID**: Write to `/publicWallpapers/bad$id/..` or >128 chars -> `PERMISSION_DENIED`.
6. **Oversized Image Payload**: Create with `imageDataUrl` > 850,000 bytes -> `PERMISSION_DENIED`.
7. **Invalid Data URL Scheme**: Create with `imageDataUrl: "javascript:alert(1)"` -> `PERMISSION_DENIED`.
8. **Unbounded Palette Array**: Create with `palette` having 10 elements -> `PERMISSION_DENIED`.
9. **Client-Forged Timestamp**: Create with client-supplied `createdAt` != `request.time` -> `PERMISSION_DENIED`.
10. **Owner Hijack on Update**: Update changing `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
11. **Unauthorized List Scraping**: List `/publicWallpapers` anonymously or without `ownerId == auth.uid` filter -> `PERMISSION_DENIED`.
12. **Cross-User Delete**: Delete `/publicWallpapers/{shareId}` owned by another user -> `PERMISSION_DENIED`.

## 3. Saved Recipes & Preferences Invariants
1. Documents in `/users/{userId}/recipes/{recipeId}` and `/users/{userId}/settings/preferences` are strictly private: verified auth required, `request.auth.uid == userId`, and `ownerId == request.auth.uid`.
2. `isValidSavedRecipe` validates every field type, enum, size bound (`name <= 64`, `prompt <= 800`, `customWidth 256..7680`, `customHeight 256..4320`), and nested `postProcess` ranges strictly on both create and update.
3. `isValidUserPreferences` bounds `exportPresets` to `<= 20` items and enforces exact allowed keys and enums.
4. `ownerId` and recipe `createdAt` are immutable; `updatedAt` must equal `request.time`.
5. Unauthenticated reads, cross-user reads/writes/lists, shadow fields, and non-`preferences` settings doc IDs are rejected with `PERMISSION_DENIED`.

