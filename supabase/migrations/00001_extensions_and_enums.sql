-- Enable required extensions in the dedicated extensions schema
create schema if not exists extensions;

create extension if not exists postgis with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- Custom enum types
create type public.user_role as enum ('citizen', 'admin');
create type public.language_code as enum ('en', 'hi');
create type public.issue_status as enum (
  'reported',
  'verified',
  'assigned',
  'in_progress',
  'resolved',
  'rejected'
);
create type public.report_kind as enum ('original', 'support');
create type public.media_purpose as enum ('report', 'resolution');
create type public.media_type as enum ('photo', 'video');
