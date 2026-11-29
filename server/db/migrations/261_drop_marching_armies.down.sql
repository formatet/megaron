-- Recreates marching_armies as it stood at migration 260 (empty; the table was dead).
CREATE TABLE marching_armies (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    world_id uuid NOT NULL,
    origin_id uuid NOT NULL,
    target_id uuid NOT NULL,
    infantry integer DEFAULT 0 NOT NULL,
    chariot integer DEFAULT 0 NOT NULL,
    ship integer DEFAULT 0 NOT NULL,
    intent text DEFAULT 'attack'::text NOT NULL,
    support_target uuid,
    departs_at timestamp with time zone NOT NULL,
    arrives_at timestamp with time zone NOT NULL,
    resolved boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    elite_infantry integer DEFAULT 0 NOT NULL,
    combat_report text,
    colony_name text,
    war_galley integer DEFAULT 0 NOT NULL,
    merchantman integer DEFAULT 0 NOT NULL,
    depart_tick integer,
    arrive_tick integer,
    CONSTRAINT marching_armies_pkey PRIMARY KEY (id),
    CONSTRAINT marching_armies_origin_id_fkey FOREIGN KEY (origin_id) REFERENCES provinces(id),
    CONSTRAINT marching_armies_support_target_fkey FOREIGN KEY (support_target) REFERENCES provinces(id),
    CONSTRAINT marching_armies_target_id_fkey FOREIGN KEY (target_id) REFERENCES provinces(id),
    CONSTRAINT marching_armies_world_id_fkey FOREIGN KEY (world_id) REFERENCES worlds(id) ON DELETE CASCADE
);
CREATE INDEX idx_marching_arrives ON marching_armies USING btree (arrives_at) WHERE (resolved = false);
