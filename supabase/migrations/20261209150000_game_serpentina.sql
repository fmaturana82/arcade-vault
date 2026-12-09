-- SPEC 09 — SERPENTINA pasa a ser jugable: solo cambia el texto largo de la ficha
-- (antes hablaba de "núcleos magenta"; ahora hay frutas de neón).
-- id, título, short, color, portada, best, plays y scores no cambian.

update public.games
set long = 'Una serpiente de luz recorre la grilla devorando frutas de neón. Cada bocado la alarga y cada cinco la acelera. Un choque contra el muro o tu propia cola y se acabó.'
where id = 'serpentina';
