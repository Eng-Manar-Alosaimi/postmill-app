-- Opt-in per-organization video tools section. Off by default.
ALTER TABLE "Organization" ADD COLUMN "videoToolsEnabled" BOOLEAN NOT NULL DEFAULT false;
