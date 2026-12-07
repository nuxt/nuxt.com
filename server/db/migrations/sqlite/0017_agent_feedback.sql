CREATE TABLE `agent_feedback` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`product` text NOT NULL,
	`module` text,
	`trigger_reason` text NOT NULL,
	`title` text NOT NULL,
	`signature` text NOT NULL,
	`report` text NOT NULL,
	`agent` text NOT NULL,
	`model` text NOT NULL,
	`nuxt_version` text,
	`status` text DEFAULT 'new' NOT NULL,
	`issue_url` text,
	`fingerprint` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `agent_feedback_signature_idx` ON `agent_feedback` (`signature`);--> statement-breakpoint
CREATE INDEX `agent_feedback_created_at_idx` ON `agent_feedback` (`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `agent_feedback_fingerprint_signature_idx` ON `agent_feedback` (`fingerprint`,`signature`);