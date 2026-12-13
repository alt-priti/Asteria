import { jsonb, pgTable, primaryKey, timestamp, varchar } from "drizzle-orm/pg-core";
import type { SkyItem } from "@/sky/model";

// An individual upsert for a bookmark, a star name or a drawing does not
// overwrite any other items saved in the same browser on another tab.
export const skyItems = pgTable(
  "sky_items",
  {
    owner: varchar("owner", { length: 64 }).notNull(),
    itemKey: varchar("item_key", { length: 48 }).notNull(),
    item: jsonb("item").$type<SkyItem>().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.owner, table.itemKey] })],
);
