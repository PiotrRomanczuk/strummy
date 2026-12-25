/**
 * RLS coverage for the content/production tables (spec 09 gap — audit
 * finding #12): `content_posts`, `content_post_metrics`, and `hashtag_sets`
 * had no RLS-real tests before this file. Since 20261203150000_content_owner
 * (OP 1486) a teacher sees only their own posts and hashtag sets (owner_id,
 * defaulting to the creator); metrics follow the post. Students get nothing.
 */

import { describeIfRls, seedTwoTeachers, type TwoTeacherFixture } from '../index';

describeIfRls('content/production tables RLS — owner-only for teachers', () => {
  let fx: TwoTeacherFixture;
  let songId: string;
  let postId: string;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    songId = await fx.seedSong('content-tables');
  }, 30_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  describe('content_posts', () => {
    it('a teacher can insert and read a content post', async () => {
      const { data, error } = await fx.teacherA.client
        .from('content_posts')
        .insert({ song_id: songId, platform: 'instagram' })
        .select('id')
        .single();
      expect(error).toBeNull();
      postId = (data as { id: string }).id;

      const { data: read, error: readError } = await fx.teacherA.client
        .from('content_posts')
        .select('id')
        .eq('id', postId);
      expect(readError).toBeNull();
      expect(read).toHaveLength(1);
    });

    it('a teacher can keep several undated drafts of one song and platform', async () => {
      const ids: string[] = [];
      try {
        for (let i = 0; i < 2; i++) {
          const { data, error } = await fx.teacherA.client
            .from('content_posts')
            .insert({ song_id: songId, platform: 'tiktok' })
            .select('id')
            .single();
          if (data) ids.push((data as { id: string }).id);
          expect(error).toBeNull();
        }
      } finally {
        if (ids.length) await fx.service.from('content_posts').delete().in('id', ids);
      }
    });

    it("another teacher cannot read, change or delete teacher A's post", async () => {
      const read = await fx.teacherB.client.from('content_posts').select('id').eq('id', postId);
      expect(read.error).toBeNull();
      expect(read.data ?? []).toHaveLength(0);

      const update = await fx.teacherB.client
        .from('content_posts')
        .update({ caption: 'hijacked' })
        .eq('id', postId)
        .select('id');
      expect(update.data ?? []).toHaveLength(0);

      const del = await fx.teacherB.client
        .from('content_posts')
        .delete()
        .eq('id', postId)
        .select('id');
      expect(del.data ?? []).toHaveLength(0);

      const { data: still } = await fx.service
        .from('content_posts')
        .select('caption, owner_id')
        .eq('id', postId)
        .single();
      expect(still?.caption).not.toBe('hijacked');
      expect(still?.owner_id).toBe(fx.teacherA.id);
    });

    it('a teacher cannot create a post owned by someone else', async () => {
      const { error } = await fx.teacherB.client
        .from('content_posts')
        .insert({ song_id: songId, platform: 'tiktok', owner_id: fx.teacherA.id });
      expect(error?.code).toBe('42501');
    });

    it('a student cannot insert or read content posts', async () => {
      const insert = await fx.studentA1.client
        .from('content_posts')
        .insert({ song_id: songId, platform: 'tiktok' });
      expect(insert.error).not.toBeNull();

      const read = await fx.studentA1.client.from('content_posts').select('id').eq('id', postId);
      expect(read.error).toBeNull();
      expect(read.data ?? []).toHaveLength(0);
    });
  });

  describe('content_post_metrics', () => {
    let metricId: string;

    afterAll(async () => {
      if (metricId) await fx.service.from('content_post_metrics').delete().eq('id', metricId);
      if (postId) await fx.service.from('content_posts').delete().eq('id', postId);
    });

    it('a teacher can insert and read metrics for a post', async () => {
      const { data, error } = await fx.teacherA.client
        .from('content_post_metrics')
        .insert({ post_id: postId, views_count: 100 })
        .select('id')
        .single();
      expect(error).toBeNull();
      metricId = (data as { id: string }).id;
    });

    it("another teacher cannot read teacher A's metrics", async () => {
      const { data, error } = await fx.teacherB.client
        .from('content_post_metrics')
        .select('id')
        .eq('post_id', postId);
      expect(error).toBeNull();
      expect(data ?? []).toHaveLength(0);
    });

    it("another teacher cannot add or delete metrics on teacher A's post", async () => {
      const insert = await fx.teacherB.client
        .from('content_post_metrics')
        .insert({ post_id: postId, views_count: 999 });
      expect(insert.error?.code).toBe('42501');

      const del = await fx.teacherB.client
        .from('content_post_metrics')
        .delete()
        .eq('id', metricId)
        .select('id');
      expect(del.data ?? []).toHaveLength(0);
      const { data } = await fx.service
        .from('content_post_metrics')
        .select('id')
        .eq('post_id', postId);
      expect(data).toHaveLength(1);
    });

    it('a student cannot read content post metrics', async () => {
      const { data, error } = await fx.studentA1.client
        .from('content_post_metrics')
        .select('id')
        .eq('post_id', postId);
      expect(error).toBeNull();
      expect(data ?? []).toHaveLength(0);
    });
  });

  describe('hashtag_sets', () => {
    let hashtagSetId: string;

    afterAll(async () => {
      if (hashtagSetId) await fx.service.from('hashtag_sets').delete().eq('id', hashtagSetId);
    });

    it('a teacher can create and read a hashtag set', async () => {
      const { data, error } = await fx.teacherA.client
        .from('hashtag_sets')
        .insert({ name: `RLS test set ${Date.now()}`, hashtags: ['#guitar', '#practice'] })
        .select('id')
        .single();
      expect(error).toBeNull();
      hashtagSetId = (data as { id: string }).id;
    });

    it("another teacher cannot read or change teacher A's hashtag set", async () => {
      const read = await fx.teacherB.client
        .from('hashtag_sets')
        .select('id')
        .eq('id', hashtagSetId);
      expect(read.data ?? []).toHaveLength(0);

      const update = await fx.teacherB.client
        .from('hashtag_sets')
        .update({ name: 'hijacked' })
        .eq('id', hashtagSetId)
        .select('id');
      expect(update.data ?? []).toHaveLength(0);

      const del = await fx.teacherB.client
        .from('hashtag_sets')
        .delete()
        .eq('id', hashtagSetId)
        .select('id');
      expect(del.data ?? []).toHaveLength(0);
      const { data } = await fx.service.from('hashtag_sets').select('name').eq('id', hashtagSetId);
      expect(data).toHaveLength(1);
      expect(data?.[0].name).not.toBe('hijacked');
    });

    it('another teacher can use the same set name as teacher A (names are unique per owner)', async () => {
      const { data: own, error: readError } = await fx.service
        .from('hashtag_sets')
        .select('name')
        .eq('id', hashtagSetId)
        .single();
      expect(readError).toBeNull();
      let copyId: string | undefined;
      try {
        const { data, error } = await fx.teacherB.client
          .from('hashtag_sets')
          .insert({ name: (own as { name: string }).name, hashtags: [] })
          .select('id')
          .single();
        copyId = (data as { id: string } | null)?.id;
        expect(error).toBeNull();
      } finally {
        if (copyId) await fx.service.from('hashtag_sets').delete().eq('id', copyId);
      }
    });

    it('a student cannot read or write hashtag sets', async () => {
      const read = await fx.studentA1.client
        .from('hashtag_sets')
        .select('id')
        .eq('id', hashtagSetId);
      expect(read.error).toBeNull();
      expect(read.data ?? []).toHaveLength(0);

      const write = await fx.studentA1.client
        .from('hashtag_sets')
        .insert({ name: `student attempt ${Date.now()}`, hashtags: [] });
      expect(write.error).not.toBeNull();
    });
  });
});
