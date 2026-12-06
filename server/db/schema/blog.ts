import { sql } from "drizzle-orm";
import { boolean, foreignKey, index, integer, pgTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core";

import { profiles } from "./profiles";

export const blogSections = pgTable(
	"blog_sections",
	{
		id: varchar("id", { length: 10 }).primaryKey(),

		parentId: varchar("parent_id", { length: 10 }),
		slug: varchar("slug", { length: 64 }).notNull(),
		title: varchar("title", { length: 160 }).notNull(),
		description: text("description"),
		sortOrder: integer("sort_order").notNull().default(0),

		createdBy: varchar("created_by", { length: 10 }).references(
			() => profiles.id,
			{ onDelete: "set null" },
		),
		updatedBy: varchar("updated_by", { length: 10 }).references(
			() => profiles.id,
			{ onDelete: "set null" },
		),

		createdAt: timestamp("created_at").defaultNow().notNull(),
		updatedAt: timestamp("updated_at").defaultNow().notNull(),
	},
	(table) => [
		foreignKey({
			columns: [table.parentId],
			foreignColumns: [table.id],
		}).onDelete("cascade"),
		uniqueIndex("blog_sections_slug_idx").on(table.slug),
		index("blog_sections_parent_id_sort_order_idx").on(
			table.parentId,
			table.sortOrder,
		),
	],
).enableRLS();

export type BlogSection = typeof blogSections.$inferSelect;

export const blogPages = pgTable(
	"blog_pages",
	{
		id: varchar("id", { length: 10 }).primaryKey(),

		sectionId: varchar("section_id", { length: 10 })
			.notNull()
			.references(() => blogSections.id, { onDelete: "cascade" }),
		slug: varchar("slug", { length: 64 }).notNull(),
		title: varchar("title", { length: 160 }).notNull(),
		summary: text("summary"),
		content: text("content").notNull(),
		sortOrder: integer("sort_order").notNull().default(0),
		publishedAt: timestamp("published_at"),
		isIndex: boolean("is_index").notNull().default(false),

		createdBy: varchar("created_by", { length: 10 }).references(
			() => profiles.id,
			{ onDelete: "set null" },
		),
		updatedBy: varchar("updated_by", { length: 10 }).references(
			() => profiles.id,
			{ onDelete: "set null" },
		),

		createdAt: timestamp("created_at").defaultNow().notNull(),
		updatedAt: timestamp("updated_at").defaultNow().notNull(),
	},
	(table) => [
		uniqueIndex("blog_pages_section_id_slug_idx").on(
			table.sectionId,
			table.slug,
		),
		uniqueIndex("blog_pages_section_id_index_idx")
			.on(table.sectionId)
			.where(sql`${table.isIndex} = true`),
		index("blog_pages_section_id_sort_order_idx").on(
			table.sectionId,
			table.sortOrder,
		),
	],
).enableRLS();

export type BlogPage = typeof blogPages.$inferSelect;
