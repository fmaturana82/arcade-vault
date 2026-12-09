-- SPEC 07 — La ficha del juego de piezas (portada cover-tetro) pasa a tener id 'tetris'.
-- Se localiza por su portada: misma fila, mismos datos y mismos scores.
-- scores.game_id no tiene ON UPDATE CASCADE: se crea la fila 'tetris', se mueven
-- los scores y se borra la fila anterior. sort_order es unique: se libera antes.

update public.games set sort_order = -sort_order
where cover = 'cover-tetro' and id <> 'tetris';

insert into public.games (id, title, short, long, cat, cover, color, best, plays, sort_order, created_at)
select 'tetris', title, short, long, cat, cover, color, best, plays, -sort_order, created_at
from public.games
where cover = 'cover-tetro' and id <> 'tetris';

update public.scores set game_id = 'tetris'
where game_id in (select id from public.games where cover = 'cover-tetro' and id <> 'tetris');

delete from public.games where cover = 'cover-tetro' and id <> 'tetris';
