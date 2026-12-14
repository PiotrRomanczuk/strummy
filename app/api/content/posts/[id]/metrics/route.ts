import { NextRequest, NextResponse } from 'next/server';
import { requireTeacher } from '@/app/api/content/_lib/require-teacher';
import { productionErrorResponse } from '@/lib/api/production-error-response';
import { appendMetric } from './handlers';

type RouteParams = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: RouteParams) {
  const gate = await requireTeacher();
  if (!gate.ok) return gate.response;
  const { id } = await params;
  const body = await req.json();
  const result = await appendMetric(gate.ctx.supabase, id, body);
  if ('error' in result) return productionErrorResponse(result);
  return NextResponse.json(result, { status: 201 });
}
