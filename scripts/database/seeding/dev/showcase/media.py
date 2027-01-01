"""Content production (videos, posts, hashtag sets, metrics) and AI assistant history."""

from __future__ import annotations

import json

from cast import TEACHER, song
from sql import ago, insert, q, uid


def content_sql() -> list[str]:
    tags = insert("hashtag_sets", ["id", "name", "description", "hashtags", "owner_id", "created_at"], [
        [q(uid("hashtag", 1)), q("Showcase: gitara PL"), q("Polskie tagi do lekcji gitary"),
         "ARRAY['#gitara','#naukagry','#lekcjegitary','#gitarawarszawa']", TEACHER, ago(50)],
        [q(uid("hashtag", 2)), q("Showcase: guitar EN"), q("Tagi po angielsku"),
         "ARRAY['#guitarlesson','#acousticguitar','#guitarcover']", TEACHER, ago(50)],
    ])
    # (n, song, title, status, type, published flags, days ago)
    videos = [(1, "zawsze", "Zawsze Tam Gdzie Ty — tutorial (4 akordy)", "ready", "tutorial", True, 20),
              (2, "perfect", "Perfect — bicie 6/8 w 30 sekund", "edited", "short", False, 9),
              (3, "kashmir", "Kashmir — riff krok po kroku", "recording", "tutorial", False, 3),
              (4, "letitbe", "Let It Be — pomysł na shorta", "idea", "short", False, 1)]
    vrows = [[q(uid("video", n)), song(k), TEACHER, q(f"showcase-drive-{n}"), q(t), q(f"showcase-{n}.mp4"),
              "'video/mp4'", q(48_000_000 + n), q(95 + n * 11), q(st), q(vt) + "::video_type", q(pub),
              q(st in ("ready", "edited")), q(st != "idea"), q(st in ("ready", "edited")),
              q(st in ("ready", "edited")), "'external'", ago(d)]
             for n, k, t, st, vt, pub, d in videos]
    vcols = ["id", "song_id", "uploaded_by", "google_drive_file_id", "title", "filename", "mime_type",
             "file_size_bytes", "duration_seconds", "production_status", "video_type", "published_to_instagram",
             "is_recording_correct", "is_well_lit", "is_audio_mixed", "is_video_edited", "mic_type", "created_at"]
    # (n, video, song, platform, status, hook, days: published ago / scheduled ahead)
    posts = [(1, 1, "zawsze", "instagram", "published", "4 akordy i grasz Lady Pank", 18),
             (2, 1, "zawsze", "tiktok", "published", "Najprostsza polska piosenka na gitarę?", 17),
             (3, 2, "perfect", "youtube_shorts", "scheduled", "Bicie 6/8 bez liczenia", -2),
             (4, 3, "kashmir", "instagram", "planned", "Riff, który zna każdy", None),
             (5, 2, "perfect", "tiktok", "failed", "Perfect na gitarze", 4)]
    prows = []
    for n, v, k, plat, st, hook, d in posts:
        pub = st == "published"
        views = [12400, 31800, 0, 0, 0][n - 1]
        prows.append([q(uid("post", n)), song(k), q(uid("video", v)), q(plat), q(st),
                      ago(d) if d is not None and d < 0 else "NULL", ago(d) if pub else "NULL", q(hook),
                      q(f"{hook}. Pełna lekcja w Strummy 🎸"), f"ARRAY['{uid('hashtag', 1)}']::uuid[]",
                      "ARRAY['#lekcjagitary']", q(views), q(views // 12), q(views // 140), q(views // 300),
                      q(views // 90), q(0.112 if pub else None),
                      ago(1) if pub else "NULL", TEACHER, ago((d or 0) + 5 if d and d > 0 else 6)])
    pcols = ["id", "song_id", "song_video_id", "platform", "status", "scheduled_at", "published_at", "hook",
             "caption", "hashtag_set_ids", "extra_hashtags", "views_count", "likes_count", "comments_count",
             "shares_count", "saves_count", "engagement_rate", "metrics_updated_at", "owner_id", "created_at"]
    metrics = [[q(uid("metric", i)), q(uid("post", p)), ago(days), q(v), q(v // 12), q(v // 140), q(v // 300),
                q(v // 90)] for i, (p, days, v) in enumerate(
                    [(1, 16, 3100), (1, 10, 9800), (1, 1, 12400), (2, 15, 8700), (2, 8, 25100), (2, 1, 31800)],
                    start=1)]
    mcols = ["id", "post_id", "captured_at", "views_count", "likes_count", "comments_count", "shares_count",
             "saves_count"]
    return [tags, insert("song_videos", vcols, vrows), insert("content_posts", pcols, prows),
            insert("content_post_metrics", mcols, metrics)]


CHAT = [
    ("Plan lekcji dla Michała", "student", [
        ("user", "Michał często odwołuje lekcje i mało ćwiczy. Jak ułożyć mu plan na grudzień?"),
        ("assistant", "Proponuję krótsze cele: jeden utwór (Free Fallin'), 10 minut dziennie, "
                      "i zadanie z nagraniem audio zamiast samooceny — łatwiej o motywację. "
                      "Na lekcji: 15 minut utworu, 10 minut techniki, 5 minut planu na tydzień."),
        ("user", "Dobre. Napisz mu krótką wiadomość po polsku."),
        ("assistant", "Cześć Michał! Na grudzień mamy jeden cel: Free Fallin' od początku do końca. "
                      "10 minut dziennie wystarczy — nagraj mi w niedzielę jedno podejście. Do czwartku!"),
    ]),
    ("Pomysły na koncert uczniów", "general", [
        ("user", "Robię koncert uczniów w styczniu, 8 osób. Jak ułożyć kolejność?"),
        ("assistant", "Zacznij od najmłodszych (Antek, Zuzia) — krótkie utwory, mniej stresu. "
                      "W środku duety, na koniec Kuba z zespołem i Maja z solówką z Hotel California."),
    ]),
]


def ai_sql() -> list[str]:
    convs, msgs, m = [], [], 0
    for c, (title, ctx, turns) in enumerate(CHAT, start=1):
        convs.append([q(uid("ai_conv", c)), TEACHER, q(title), "'openrouter/anthropic/claude-sonnet'",
                      q(ctx) + "::ai_context_type", ago(10 * c), ago(10 * c - 0.01)])
        for role, text in turns:
            m += 1
            msgs.append([q(uid("ai_msg", m)), q(uid("ai_conv", c)), q(role) + "::ai_message_role", q(text),
                         q(420 if role == "assistant" else None), f"{ago(10 * c)} + make_interval(secs => {m * 40})"])
    gen = [[q(uid("ai_msg", 500)), TEACHER, "'post_lesson_summary'::ai_generation_type",
            q(json.dumps({"student_name": "Emma", "songs_covered": "Heaven, Perfect"})) + "::jsonb",
            q("Emma pracowała dziś nad Heaven i Perfect. Zmiany akordów płynniejsze, refren do dopracowania."),
            "true", "'openrouter'", "'anthropic/claude-sonnet'", "true", ago(5)]]
    return [
        insert("ai_conversations", ["id", "profile_id", "title", "model_id", "context_type", "created_at",
                                    "updated_at"], convs),
        insert("ai_messages", ["id", "conversation_id", "role", "content", "tokens_used", "created_at"], msgs),
        insert("ai_generations", ["id", "profile_id", "generation_type", "input_params", "output_content",
                                  "is_successful", "provider", "model_id", "is_starred", "created_at"], gen),
    ]
