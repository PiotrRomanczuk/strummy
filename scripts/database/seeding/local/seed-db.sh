#!/bin/bash

# Database Seed Script
# Rebuilds the LOCAL Supabase stack from the migrations and supabase/seed.sql.
# The CLI has no `supabase db seed` (#3746), and seed.sql cannot be applied
# twice (its song COPY collides on primary keys), so the only way to
# "re-apply the sample data" is a reset: everything else in the local
# database is wiped.

set -e

# Never on the production host (uwh) — see scripts/database/prod-guard.sh.
# shellcheck source=scripts/database/prod-guard.sh
source "$(dirname "${BASH_SOURCE[0]}")/../../prod-guard.sh"
refuse_on_production_host

echo "🌱 DATABASE SEEDING"
echo "=================="

# Check if Supabase is running
if ! curl -s http://localhost:54321/health > /dev/null; then
    echo "❌ Supabase is not running. Please start it first:"
    echo "   ./scripts/setup/setup-db.sh"
    exit 1
fi

echo "✅ Supabase is running"

if [ "${1:-}" != "--yes" ]; then
    read -r -p "This wipes the local database and reloads the sample data. Continue? [y/N] " answer
    [[ "$answer" =~ ^[Yy]$ ]] || { echo "Aborted."; exit 1; }
fi

echo "🌱 Resetting the local database (migrations + supabase/seed.sql)..."
supabase db reset --local

echo ""
echo "📊 Seeded data summary:"
echo "======================"

# Query and display seeded data counts
psql "postgresql://postgres:postgres@localhost:54322/postgres" << 'EOL'
SELECT 'Users' as table_name, COUNT(*) as count FROM profiles
UNION ALL
SELECT 'Songs', COUNT(*) FROM songs
UNION ALL
SELECT 'Lessons', COUNT(*) FROM lessons
UNION ALL
SELECT 'Lesson Songs', COUNT(*) FROM lesson_songs
UNION ALL
SELECT 'Tasks', COUNT(*) FROM task_management;
EOL

echo ""
echo "✅ Database seeded successfully!"
echo ""
echo "🎯 You can now:"
echo "• Test the application with sample data"
echo "• Run TDD cycles with realistic data"
echo "• Develop features against populated database"
echo ""
echo "🔗 Access Supabase Studio: http://localhost:54323"