CREATE TABLE IF NOT EXISTS public.webinar_communities (
 campaign text NOT NULL,
 day integer NOT NULL CHECK(day BETWEEN 1 AND 10),
 name text NOT NULL,
 invite_url text NOT NULL CHECK(invite_url ~ '^https://chat[.]whatsapp[.]com/[A-Za-z0-9]+$'),
 opens_at timestamptz NOT NULL,
 PRIMARY KEY(campaign,day)
);
CREATE TABLE IF NOT EXISTS public.webinar_community_assignments (
 campaign text NOT NULL,
 contact_id text NOT NULL,
 day integer NOT NULL,
 assigned_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(campaign,contact_id),
 FOREIGN KEY(campaign,day) REFERENCES public.webinar_communities(campaign,day)
);
REVOKE ALL ON public.webinar_communities,public.webinar_community_assignments FROM PUBLIC;
