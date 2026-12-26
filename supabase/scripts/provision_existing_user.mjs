#!/usr/bin/env node
/**
 * Admin script to provision an existing Android Gastos user in Supabase Auth.
 * Run locally from your computer — NEVER bundle SUPABASE_SERVICE_ROLE_KEY in the app!
 *
 * Usage:
 *   $env:SUPABASE_URL="https://YOUR_REF.supabase.co"
 *   $env:SUPABASE_SERVICE_ROLE_KEY="YOUR_SERVICE_ROLE_KEY"
 *   node supabase/scripts/provision_existing_user.mjs user@example.com
 */
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const email = process.argv[2]?.trim().toLowerCase();
const customPassword = process.argv[3]?.trim();

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!email || !email.includes('@')) {
  console.error('Usage: node supabase/scripts/provision_existing_user.mjs <valid-email> [optional-temp-password]');
  process.exit(1);
}
if (!supabaseUrl || !serviceRoleKey) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables.');
  process.exit(1);
}

const tempPassword =
  customPassword ||
  `Gastos-${crypto.randomBytes(6).toString('base64url').slice(0, 8)}!1`;

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function main() {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: tempPassword,
    email_confirm: true,
    app_metadata: { must_change_password: true, provisioned_from: 'android_legacy' },
  });

  if (error) {
    console.error('Failed to provision user:', error.message);
    process.exit(1);
  }

  console.log('✓ Provisioned Gastos user successfully:');
  console.log(`  User ID:       ${data.user.id}`);
  console.log(`  Email:         ${data.user.email}`);
  console.log(`  Temp Password: ${tempPassword}`);
  console.log('  Email Confirmed: true');
  console.log('  Must Change Password on First Login: true');
}

main();
