-- =====================================================================
-- 03 - Menus de EVENTOS (fichas de produccion) y equivalencias con las ODS
-- Se puede ejecutar mas de una vez: no duplica nada.
-- Todas las lineas se cargan con revisada = false (para que las revises).
-- =====================================================================

insert into public.menus (nombre, area, descripcion) values
  ('Finger Opción 1', 'eventos', 'Ficha de produccion importada de la plantilla Excel'),
  ('Finger Opción 2', 'eventos', 'Ficha de produccion importada de la plantilla Excel'),
  ('Finger Opción 3', 'eventos', 'Ficha de produccion importada de la plantilla Excel'),
  ('Finger Opción 4', 'eventos', 'Ficha de produccion importada de la plantilla Excel'),
  ('Cóctel gastronómico I', 'eventos', 'Ficha de produccion importada de la plantilla Excel'),
  ('Cóctel de Navidad I', 'eventos', 'Ficha de produccion importada de la plantilla Excel')
on conflict (nombre) do nothing;

-- Finger Opción 1: 50 lineas
insert into public.menu_lineas (menu_id, orden, grupo, componente, unidad, cantidad_por_pax, porcentaje, divisor, fila_plantilla, revisada)
select m.id, v.fila, v.grupo, v.componente, v.unidad, v.cant, v.pct, v.div, v.fila, false
from (values
  (4, 'Ensalada Cobb de Pollo', 'Bacon crudo en finas julianas', 'g', 10, 1, 1),
  (5, 'Ensalada Cobb de Pollo', 'Dados de pollo crudo', 'g', 35, 1, 1),
  (6, 'Ensalada Cobb de Pollo', 'Huevos cocidos rallado', 'g', 8, 1, 1),
  (7, 'Ensalada Cobb de Pollo', 'Mézclum', 'g', 10, 1, 1),
  (8, 'Ensalada Cobb de Pollo', 'Tomate Cherry cortado en 1/4 (Decoración)', 'ud', 1, 1, 1),
  (9, 'Ensalada Cobb de Pollo', 'Vinagreta tradicional', 'g', 10, 1, 1),
  (10, 'Wrap de verduras', 'Verduras asadas en julianas', 'g', 200, 1, 8),
  (11, 'Wrap de verduras', 'Mayo- Sriracha (Un punto de decoración)', 'g', 3, 1, 1),
  (12, 'Wrap de verduras', 'Queso feta', 'g', 25, 1, 8),
  (13, 'Wrap de verduras', 'Tortillas de harina de trigo', 'ud', 1, 1, 8),
  (14, 'Wrap de verduras', 'Brochetas lacitos 9 cm', 'ud', 1, 1, 1),
  (15, 'Ensalada Asiática', 'Gambas', 'g', 40, 1, 1),
  (16, 'Ensalada Asiática', 'Pepino media luna gruesa', 'g', 40, 1, 1),
  (17, 'Ensalada Asiática', 'Aderezo asiático', 'g', 12, 1, 1),
  (18, 'Ensalada Asiática', 'Huevas de tobiko', 'g', 2, 1, 1),
  (19, 'Ensalada Asiática', 'Micro germinado', 'g', 2, 1, 1),
  (20, 'Mini bocadillo', 'Barrita de tomate', 'ud', 1, 1, 1),
  (21, 'Mini bocadillo', 'Ensalada de pollo', 'g', 20, 1, 1),
  (22, 'Mini bocadillo', 'Pimiento de piquillo y cebolla roja + aceite.', 'g', 8, 1, 1),
  (23, 'Ensalada de Capresse', 'Pesto', 'g', 10, 1, 1),
  (24, 'Ensalada de Capresse', 'Perlas de mozzarella cortada a la mitad', 'ud', 2, 1, 1),
  (25, 'Ensalada de Capresse', 'Rucula-Mezclum', 'g', 15, 1, 1),
  (26, 'Ensalada de Capresse', 'Tomate Cherry, cortado a la mitad', 'ud', 1, 1, 1),
  (27, 'Gazpacho de Guisantes', 'Gazpacho de Guisantes', 'g', 100, 1, 1),
  (28, 'Caldo de cocido con su bola', 'Caldo de cocido', 'g', 100, 1, 1),
  (29, 'Caldo de cocido con su bola', 'Bola a la mitad (Rodajas)', 'ud', 1, 1, 1),
  (30, 'Caldo de cocido con su bola', 'Tenedor de madera', 'ud', 1, 1, 1),
  (33, 'Albóndigas veganas', 'Albóndigas veganas', 'ud', 2, 1, 1),
  (34, 'Albóndigas veganas', 'Salsa Curry', 'g', 10, 1, 1),
  (35, 'Albóndigas veganas', 'Verduras crujientes de la india', 'g', 20, 1, 1),
  (36, 'Mini Hamburguesa', 'Bacon estilo crispí (Loncha-pequeña)', 'ud', 1, 1, 1),
  (37, 'Mini Hamburguesa', 'Brocheta de Golf 6 cm', 'ud', 1, 1, 1),
  (38, 'Mini Hamburguesa', 'Cebolla caramelizada', 'g', 5, 1, 1),
  (39, 'Mini Hamburguesa', 'Hamburguesa de ternera', 'ud', 1, 1, 1),
  (40, 'Mini Hamburguesa', 'Mini pan de hamburguesa', 'ud', 1, 1, 1),
  (41, 'Mini Hamburguesa', 'Queso Cheddar', 'ud', 1, 1, 1),
  (42, 'Mini quiche', 'Calabacín en brunoise', 'g', 1.5, 1, 1),
  (43, 'Mini quiche', 'Mezcla royal', 'g', 8, 1, 1),
  (44, 'Mini quiche', 'Tomate seco brunoise', 'g', 1.5, 1, 1),
  (45, 'Mini quiche', 'Mini Tartaleta', 'ud', 1, 1, 1),
  (46, 'Brocheta de pollo hawaiano', 'Aderezo Hawaiano', 'g', 5, 1, 1),
  (47, 'Brocheta de pollo hawaiano', 'Brocheta de golf 9 cm', 'ud', 1, 1, 1),
  (48, 'Brocheta de pollo hawaiano', 'Cubo de piña asada', 'ud', 2, 1, 1),
  (49, 'Brocheta de pollo hawaiano', 'Solomillo de pollo (Trozos)', 'ud', 2, 1, 1),
  (50, 'Keftas de cordero', 'Keftas de cordero', 'ud', 1, 1, 1),
  (51, 'Keftas de cordero', 'Salsa Tzatziki', 'g', 10, 1, 1),
  (52, 'Keftas de cordero', 'Brochetas de Golf 9 cm', 'ud', 1, 1, 1),
  (53, 'Postres', 'Brochetas de frutas', 'ud', 1, 1, 1),
  (54, 'Postres', 'Trio de eclairs clásicos', 'ud', 1, 1, 1),
  (55, 'Postres', 'Mini tartaleta de limón', 'ud', 1, 1, 1)
) as v(fila, grupo, componente, unidad, cant, pct, div)
join public.menus m on m.nombre = 'Finger Opción 1'
where not exists (select 1 from public.menu_lineas x where x.menu_id = m.id);

-- Finger Opción 2: 51 lineas
insert into public.menu_lineas (menu_id, orden, grupo, componente, unidad, cantidad_por_pax, porcentaje, divisor, fila_plantilla, revisada)
select m.id, v.fila, v.grupo, v.componente, v.unidad, v.cant, v.pct, v.div, v.fila, false
from (values
  (4, 'Ensalada de Garbanzo', 'Cebolla morada en brunoise', 'g', 5, 1, 1),
  (5, 'Ensalada de Garbanzo', 'Garbanzo aliñado', 'g', 20, 1, 1),
  (6, 'Ensalada de Garbanzo', 'Pimiento de piquillo en juliana', 'g', 10, 1, 1),
  (7, 'Ensalada de Garbanzo', 'Pimiento verde en brunoise', 'g', 7, 1, 1),
  (8, 'Ensalada de Garbanzo', 'Queso semicurado en dados 1 cm (M.G 7-8)', 'g', 10, 1, 1),
  (9, 'Ensalada de Garbanzo', 'Vinagre de vino tinto', 'g', 5, 1, 1),
  (10, 'Mini Chapata', 'Mini chapata', 'ud', 1, 1, 1),
  (11, 'Mini Chapata', 'Jamón - Ración', 'ud', 1, 1, 1),
  (12, 'Mini Chapata', 'Tumaca', 'g', 10, 1, 1),
  (13, 'Mini Bowl de Aceitunas', 'Queso-semicurado cubos 2 cm (M.G 15 -16)', 'ud', 2, 1, 1),
  (14, 'Mini Bowl de Aceitunas', 'Aceitunas Kalamata', 'ud', 1, 1, 1),
  (15, 'Mini Bowl de Aceitunas', 'Aceitunas negra', 'ud', 2, 1, 1),
  (16, 'Mini Bowl de Aceitunas', 'Aceitunas verde', 'ud', 3, 1, 1),
  (17, 'Mini Bowl de Aceitunas', 'Aliño de Bowl', 'g', 10, 1, 1),
  (18, 'Ensalada Campera con Bacalao', 'Aceituna verde en rodajas (Decoración)', 'g', 3, 1, 1),
  (19, 'Ensalada Campera con Bacalao', 'Cebolla morada en brunoise', 'g', 5, 1, 1),
  (20, 'Ensalada Campera con Bacalao', 'Huevo rallado', 'g', 5, 1, 1),
  (21, 'Ensalada Campera con Bacalao', 'Cubos de bacalao (Decoración)', 'ud', 4, 1, 1),
  (22, 'Ensalada Campera con Bacalao', 'Patata en cubos de 1 cm, cruda', 'g', 50, 1, 1),
  (23, 'Ensalada Campera con Bacalao', 'Pimiento rojo en brunoise', 'g', 3.5, 1, 1),
  (24, 'Ensalada Campera con Bacalao', 'Pimiento verde en brunoise', 'g', 3.5, 1, 1),
  (25, 'Ensalada Campera con Bacalao', 'Vinagreta tradicional', 'g', 15, 1, 1),
  (26, 'Pan de Cristal', 'Tosta de pan chapata de cristal (M.G 10)', 'ud', 1, 1, 1),
  (27, 'Pan de Cristal', 'Ensalada de cangrejo', 'g', 20, 1, 1),
  (28, 'Pan de Cristal', 'Huevas lumpo', 'g', 1, 1, 1),
  (29, 'Pan de Cristal', 'Micro germinados de guisantes', 'g', 2, 1, 1),
  (31, 'Gazpacho Tradicional', 'Gazpacho tradicional', 'g', 100, 1, 1),
  (32, 'Gazpacho Tradicional', 'Pimiento rojo en brunoise', 'g', 5, 1, 1),
  (33, 'Gazpacho Tradicional', 'Pimiento verde en brunoise', 'g', 5, 1, 1),
  (34, 'Gazpacho Tradicional', 'Cebolla blanca en brunoise', 'g', 5, 1, 1),
  (35, 'Gazpacho Tradicional', 'Pepino en brunoise', 'g', 5, 1, 1),
  (36, 'Consomé Asiático', 'Consomé', 'g', 80, 1, 1),
  (37, 'Consomé Asiático', 'Gyoza de Langostino', 'ud', 1, 1, 1),
  (38, 'Consomé Asiático', 'Zanahoria en finas juliana', 'g', 2, 1, 1),
  (39, 'Consomé Asiático', 'Cebollino chino en rodajas', 'g', 2, 1, 1),
  (40, 'Arroz Señoret (Estación de arroz)', 'Arroz Señoret (Estación de arroz)', 'g', 100, 1, 1),
  (41, 'Albóndigas', 'Albóndigas de 20 grs cada una', 'ud', 2, 1, 1),
  (42, 'Albóndigas', 'Salsa de Vino Tinto', 'g', 15, 1, 1),
  (43, 'Surtido de Croquetas', 'Bacalao', 'ud', 1.5, 1, 3),
  (44, 'Surtido de Croquetas', 'Boletus', 'ud', 1.5, 1, 3),
  (45, 'Surtido de Croquetas', 'Jamón', 'ud', 1.5, 1, 3),
  (46, 'Crujiente de Rabo', 'Crujiente de rabo de toro', 'ud', 1, 1, 1),
  (47, 'Crujiente de Rabo', 'Aderezo Frances', 'g', 3, 1, 1),
  (48, 'Patalones', 'Patatas Bravas', 'ud', 2, 1, 1),
  (49, 'Patalones', 'Mejillones escabeche', 'ud', 2, 1, 1),
  (50, 'Patalones', 'Emulsión de salsa escabeche', 'g', 3, 1, 1),
  (51, 'Patalones', 'Alioli', 'g', 3, 1, 1),
  (52, 'Patalones', 'Perlas de yuku - limón', 'g', 2, 1, 1),
  (53, 'Postres', 'Arroz con leche', 'g', 60, 1, 1),
  (54, 'Postres', 'Mini torrijas', 'ud', 1, 1, 1),
  (55, 'Postres', 'Brochetas de frutas', 'ud', 1, 1, 1)
) as v(fila, grupo, componente, unidad, cant, pct, div)
join public.menus m on m.nombre = 'Finger Opción 2'
where not exists (select 1 from public.menu_lineas x where x.menu_id = m.id);

-- Finger Opción 3: 49 lineas
insert into public.menu_lineas (menu_id, orden, grupo, componente, unidad, cantidad_por_pax, porcentaje, divisor, fila_plantilla, revisada)
select m.id, v.fila, v.grupo, v.componente, v.unidad, v.cant, v.pct, v.div, v.fila, false
from (values
  (4, 'Ensalada Mixta', 'Aceituna verde en rodajas', 'g', 4, 1, 1),
  (5, 'Ensalada Mixta', 'Cebolla roja en finas julianas', 'g', 5, 1, 1),
  (6, 'Ensalada Mixta', 'Mézclum', 'g', 15, 1, 1),
  (7, 'Ensalada Mixta', 'Pepino en media luna sin semilla', 'g', 7, 1, 1),
  (8, 'Ensalada Mixta', 'Tomate Cherry, cortado a la mitad', 'ud', 1, 1, 1),
  (9, 'Ensalada Mixta', 'Ventresca', 'g', 7, 1, 1),
  (10, 'Ensalada Mixta', 'Vinagreta tradicional con orégano', 'g', 10, 1, 1),
  (11, 'Ensaladilla', 'Ensaladilla', 'g', 60, 1, 1),
  (12, 'Ensaladilla', 'Tomate Cherry (1/4) Decoración', 'ud', 0.25, 1, 1),
  (13, 'Ensaladilla', 'Atún (Decoración)', 'g', 5, 1, 1),
  (14, 'Ensaladilla', 'Cebollino (Decoración)', 'g', 3, 1, 1),
  (15, 'Matrimonio', 'Anchoa', 'ud', 1, 1, 1),
  (16, 'Matrimonio', 'Boquerón', 'ud', 1, 1, 1),
  (17, 'Matrimonio', 'Cebollino Decoración', 'g', 3, 1, 1),
  (18, 'Matrimonio', 'Pan Barrita de cereales', 'ud', 0.5, 1, 1),
  (19, 'Matrimonio', 'Perlas de aceite de oliva Decoración', 'g', 3, 1, 1),
  (20, 'Matrimonio', 'Tumaca', 'g', 10, 1, 1),
  (21, 'Ensalada de Judías', 'Cecina (Maquina 2-3 grosor) cortado en juliana', 'g', 10, 1, 1),
  (22, 'Ensalada de Judías', 'Judías congeladas', 'g', 25, 1, 1),
  (23, 'Ensalada de Judías', 'Majao', 'g', 2, 1, 1),
  (24, 'Salmorejo', 'Huevo', 'g', 5, 1, 1),
  (25, 'Salmorejo', 'Jamón', 'g', 5, 1, 1),
  (26, 'Salmorejo', 'Salmorejo', 'g', 90, 1, 1),
  (30, 'Ensalada de Pasta', 'Berenjena en cubos de 2 cm', 'ud', 4, 1, 1),
  (31, 'Ensalada de Pasta', 'Pimiento rojo cocido', 'g', 5, 1, 1),
  (32, 'Ensalada de Pasta', 'Pimiento verde cocido', 'g', 5, 1, 1),
  (33, 'Ensalada de Pasta', 'Lacito (Pasta)', 'g', 10, 1, 1),
  (34, 'Ensalada de Pasta', 'Queso fresco (Burgo) en cubos de 1 cm', 'ud', 3, 1, 1),
  (35, 'Ensalada de Pasta', 'Tomate Cherry confitado, cortado a la mitad', 'ud', 1, 1, 1),
  (36, 'Ensalada de Pasta', 'Rúcula', 'g', 5, 1, 1),
  (37, 'Ensalada de Pasta', 'Vinagreta tradicional', 'g', 10, 1, 1),
  (38, 'Sopa Castellana', 'Sopa Castellana', 'g', 90, 1, 1),
  (39, 'Arroz', 'Arroz negro', 'g', 80, 1, 1),
  (40, 'Arroz', 'Alioli', 'g', 10, 1, 1),
  (41, 'Bocatin de Lomo', 'Aderezo francés', 'g', 5, 1, 1),
  (42, 'Bocatin de Lomo', 'Cuñas de queso semicurado (Maquina 2-3 grosor)', 'ud', 2, 1, 1),
  (43, 'Bocatin de Lomo', 'Lomo (Lonchas, maquina 2-3 grosor)', 'ud', 2, 1, 1),
  (44, 'Bocatin de Lomo', 'Mini chapatita', 'ud', 1, 1, 1),
  (45, 'Bocatin de Lomo', 'Pimiento de piquillo (medio pimiento)', 'ud', 0.5, 1, 1),
  (46, 'Croquetas Surtidas', 'Txipiron (Chipirón)', 'ud', 1.5, 1, 2),
  (47, 'Croquetas Surtidas', 'Rabo de Toro', 'ud', 1.5, 1, 2),
  (48, 'Empanadas', 'Empanada de Bacalao y Pasas (Trozos)', 'ud', 1, 1, 2),
  (49, 'Empanadas', 'Empanada de Gallega (Trozos)', 'ud', 1, 1, 2),
  (50, 'Potaje de Vigilia', 'Potaje de Vigilia', 'g', 90, 1, 1),
  (51, 'Potaje de Vigilia', 'Espinaca', 'g', 5, 1, 1),
  (52, 'Potaje de Vigilia', 'Buñuelos de Bacalao (Mini)', 'ud', 1, 1, 1),
  (53, 'Postres', 'Mini pastel de nata', 'ud', 1, 1, 1),
  (54, 'Postres', 'Brochetas de frutas', 'ud', 1, 1, 1),
  (55, 'Postres', 'Buñuelos', 'ud', 1, 1, 1)
) as v(fila, grupo, componente, unidad, cant, pct, div)
join public.menus m on m.nombre = 'Finger Opción 3'
where not exists (select 1 from public.menu_lineas x where x.menu_id = m.id);

-- Finger Opción 4: 36 lineas
insert into public.menu_lineas (menu_id, orden, grupo, componente, unidad, cantidad_por_pax, porcentaje, divisor, fila_plantilla, revisada)
select m.id, v.fila, v.grupo, v.componente, v.unidad, v.cant, v.pct, v.div, v.fila, false
from (values
  (4, 'Ensalada verduras asadas', 'Verduras asadas en julianas', 'g', 70, 1, 1),
  (5, 'Ensalada verduras asadas', 'Tofu en cubos', 'g', 10, 1, 1),
  (6, 'Ensalada verduras asadas', 'Vinagreta tradicional', 'g', 10, 1, 1),
  (7, 'Falafel', 'Falafel', 'ud', 2, 1, 1),
  (8, 'Falafel', 'Crema de pimiento de piquillo y tofu', 'g', 15, 1, 1),
  (9, 'Brochetas', 'Pesto', 'g', 10, 1, 1),
  (10, 'Brochetas', 'Calabacín en cubos', 'ud', 2, 1, 1),
  (11, 'Brochetas', 'Tomate Cherrys', 'ud', 2, 1, 1),
  (12, 'Ensalada Vegana', 'Patata cruda en cubos', 'g', 50, 1, 1),
  (13, 'Ensalada Vegana', 'Heura frita (Decoración)', 'ud', 3, 1, 1),
  (14, 'Ensalada Vegana', 'Zanahoria en julianas', 'g', 10, 1, 1),
  (15, 'Ensalada Vegana', 'Pepinillo en julianas (Decoración)', 'g', 10, 1, 1),
  (16, 'Ensalada Vegana', 'Cebolla roja en juliana encurtida (Decoración)', 'g', 5, 1, 1),
  (17, 'Ensalada Vegana', 'Vinagreta tradicional', 'g', 10, 1, 1),
  (18, 'Tostones', 'Guacamole', 'g', 15, 1, 1),
  (19, 'Tostones', 'Tostones', 'ud', 1, 1, 1),
  (20, 'Crema', 'Crema de Calabaza', 'g', 70, 1, 1),
  (21, 'Crema', 'Nueces Garrapiñadas', 'g', 5, 1, 1),
  (22, 'Hamburguesa vegana', 'Mini pan de hamburguesa', 'ud', 1, 1, 1),
  (23, 'Hamburguesa vegana', 'Hamburguesa de alcachofa', 'ud', 1, 1, 1),
  (24, 'Hamburguesa vegana', 'Tomate seco', 'ud', 0.5, 1, 1),
  (25, 'Hamburguesa vegana', 'Rúcula - Espinaca', 'g', 6, 1, 1),
  (26, 'Hamburguesa vegana', 'Aderezo de Sésamo', 'g', 5, 1, 1),
  (27, 'Salteado', 'Pisto (Ratatouille Ultracongelado)', 'g', 40, 1, 1),
  (28, 'Salteado', 'Crema de Tahini', 'g', 10, 1, 1),
  (29, 'Salteado', 'Chorizo vegano (Trozos)', 'ud', 2, 1, 1),
  (30, 'Chili', 'Chili vegano', 'g', 50, 1, 1),
  (31, 'Chili', 'Nachos', 'ud', 3, 1, 1),
  (32, 'Verduras crujientes', 'Verduras crujientes fritas', 'g', 20, 1, 1),
  (33, 'Verduras crujientes', 'Salsa curry', 'g', 10, 1, 1),
  (34, 'Verduras crujientes', 'Arroz de Jazmin', 'g', 30, 1, 1),
  (35, 'Lentejas', 'Salteado dos lentejas (Poelee Dahl)', 'g', 40, 1, 1),
  (36, 'Lentejas', 'Embutido vegano trocitos', 'ud', 2, 1, 1),
  (37, 'Postres', 'Brochetas de frutas', 'ud', 1, 1, 1),
  (38, 'Postres', 'Brownie vegano', 'ud', 1, 1, 1),
  (39, 'Postres', 'Bowl de Acai y Guaraná con plátano y frutos rojos', 'g', 50, 1, 1)
) as v(fila, grupo, componente, unidad, cant, pct, div)
join public.menus m on m.nombre = 'Finger Opción 4'
where not exists (select 1 from public.menu_lineas x where x.menu_id = m.id);

-- Cóctel gastronómico I: 34 lineas
insert into public.menu_lineas (menu_id, orden, grupo, componente, unidad, cantidad_por_pax, porcentaje, divisor, fila_plantilla, revisada)
select m.id, v.fila, v.grupo, v.componente, v.unidad, v.cant, v.pct, v.div, v.fila, false
from (values
  (4, 'Tosta Mediterránea', 'Tosta o media regañada', 'ud', 1, 1, 1),
  (5, 'Tosta Mediterránea', 'Relleno de atún', 'g', 25, 1, 1),
  (6, 'Tosta Mediterránea', 'Huevo de codorniz (1/4)', 'ud', 1, 1, 4),
  (7, 'Caprino alla salsa Rossa', 'Queso desmenuzado de cabra', 'g', 5, 1, 1),
  (8, 'Caprino alla salsa Rossa', 'Salsa Rossa - Tomate Cherry', 'ud', 4, 1, 1),
  (9, 'Caprino alla salsa Rossa', 'Media regañada', 'ud', 1, 1, 1),
  (10, 'Langostino salteado', 'Langostino', 'ud', 1, 1, 1),
  (11, 'Langostino salteado', 'Pure de guisantes', 'g', 20, 1, 1),
  (12, 'Aceitunas verdes fritas', 'Aceitunas verdes fritas', 'ud', 1, 1, 1),
  (13, 'Judías verdes', 'Judías verdes', 'g', 25, 1, 1),
  (14, 'Judías verdes', 'Cebolla frita (Decoración)', 'g', 5, 1, 1),
  (15, 'Cha Bo', 'Mini albóndigas (Estilo hamburguesa)', 'ud', 2, 1, 1),
  (16, 'Cha Bo', 'Salsa Agridulce', 'g', 10, 1, 1),
  (17, 'Paigu', 'Costillitas chinas', 'ud', 2, 1, 1),
  (18, 'Paigu', 'Salsa Barbacoa', 'g', 20, 1, 1),
  (19, 'Chao ton', 'Tortillas de gambas', 'ud', 1, 1, 1),
  (20, 'Chao ton', 'Salsa Spicy o Mayo Sriracha', 'g', 3, 1, 1),
  (21, 'Chao ton', 'Zanahoria en juliana', 'g', 3, 1, 1),
  (22, 'Chao ton', 'Cebollino en juliana', 'g', 3, 1, 1),
  (23, 'Chao ton - vegano', 'Todman Khao Phad', 'ud', 1, 0.25, 1),
  (24, 'Chao ton - vegano', 'Salsa Spicy o Mayo Sriracha', 'g', 3, 0.25, 1),
  (25, 'Chao ton - vegano', 'Zanahoria en juliana', 'g', 3, 0.25, 1),
  (26, 'Chao ton - vegano', 'Cebollino en juliana', 'g', 3, 0.25, 1),
  (27, 'Selección de croquetas', 'Jamón', 'ud', 1.5, 1, 3),
  (28, 'Selección de croquetas', 'Boletus', 'ud', 1.5, 1, 3),
  (29, 'Selección de croquetas', 'Bacalao', 'ud', 1.5, 1, 3),
  (32, 'Crujiente', 'Crujiente de rabo de toro', 'ud', 1, 1, 1),
  (33, 'Crujiente', 'Jugo de rabo de toro', 'g', 5, 1, 1),
  (34, 'Merluza', 'Merluza crujiente', 'ud', 1, 1, 1),
  (35, 'Merluza', 'Alioli de piquillo', 'g', 5, 1, 1),
  (36, 'Postres', 'Gominolas de frutas', 'ud', 2, 1, 1),
  (37, 'Postres', 'Mini crocanti', 'ud', 1, 1, 1),
  (38, 'Postres', 'Rocas de té matcha', 'ud', 1, 1, 1),
  (39, 'Postres', 'Trufas de chocolate blanco', 'ud', 1, 1, 1)
) as v(fila, grupo, componente, unidad, cant, pct, div)
join public.menus m on m.nombre = 'Cóctel gastronómico I'
where not exists (select 1 from public.menu_lineas x where x.menu_id = m.id);

-- Cóctel de Navidad I: 30 lineas
insert into public.menu_lineas (menu_id, orden, grupo, componente, unidad, cantidad_por_pax, porcentaje, divisor, fila_plantilla, revisada)
select m.id, v.fila, v.grupo, v.componente, v.unidad, v.cant, v.pct, v.div, v.fila, false
from (values
  (4, 'Surtido de Croquetas', 'Cocido', 'ud', 1.5, 1, 3),
  (5, 'Surtido de Croquetas', 'Rabo de toro', 'ud', 1.5, 1, 3),
  (6, 'Surtido de Croquetas', 'Merluza con gambas', 'ud', 1.5, 1, 3),
  (7, 'Mini Tartaleta', 'Mini Tartaleta', 'ud', 1, 1, 1),
  (8, 'Mini Tartaleta', 'ChilI Vegano', 'g', 8, 1, 1),
  (9, 'Mini Tartaleta', 'Mini Tartaleta', 'ud', 1, 1, 1),
  (10, 'Mini Tartaleta', 'Tartar de salchichon', 'g', 8, 1, 1),
  (11, 'Langostino crujiente', 'Langostino crujientes', 'ud', 1, 1, 1),
  (12, 'Langostino crujiente', 'Salsa agridulce', 'g', 5, 1, 1),
  (13, 'Gambas de Cristal', 'Gambas de Cristal', 'g', 20, 1, 1),
  (14, 'Gambas de Cristal', 'Alioli negro', 'g', 3, 1, 1),
  (15, 'Cremoso de Tetilla', 'Cremoso de Tetilla', 'ud', 1, 1, 1),
  (16, 'Cremoso de Tetilla', 'Salsa de membrillo', 'g', 3, 1, 1),
  (17, 'Mini Hamburguesa', 'Bacon estilo crispí (Loncha-pequeña)', 'ud', 1, 1, 1),
  (18, 'Mini Hamburguesa', 'Brocheta de Golf 6 cm', 'ud', 1, 1, 1),
  (19, 'Mini Hamburguesa', 'Hamburguesa de ternera', 'ud', 1, 1, 1),
  (20, 'Mini Hamburguesa', 'Mini pan de hamburguesa', 'ud', 1, 1, 1),
  (21, 'Mini Hamburguesa', 'Queso Cheddar', 'ud', 1, 1, 1),
  (22, 'Empanadas', 'Empanada de Bacalao y Pasas (Trozos)', 'ud', 1, 1, 1),
  (23, 'Empanadas', 'Empanada Gallega (Trozos)', 'ud', 1, 1, 1),
  (24, 'Empanadas', 'Empanada de verduras con pisto (Trozos)', 'ud', 1, 1, 1),
  (25, 'Blinis de salmón', 'Blinis', 'ud', 1, 1, 1),
  (26, 'Blinis de salmón', 'Rosita de Salmón ahumado', 'ud', 1, 1, 1),
  (27, 'Blinis de salmón', 'Queso crema especiado con eneldo o tomillo', 'g', 3, 1, 1),
  (28, 'Hakao', 'Hakao de Langostino', 'ud', 1, 1, 1),
  (29, 'Hakao', 'Gelatina agridulce', 'g', 3, 1, 1),
  (30, 'Gyozas de pato', 'Gyozas de pato', 'ud', 1, 1, 1),
  (31, 'Gyozas de pato', 'Salsa de naranja', 'g', 10, 1, 1),
  (32, 'Postres', 'Mini Chesscake pasión', 'ud', 1, 1, 1),
  (33, 'Postres', 'Mini polvorenes mixtas', 'ud', 1, 1, 1)
) as v(fila, grupo, componente, unidad, cant, pct, div)
join public.menus m on m.nombre = 'Cóctel de Navidad I'
where not exists (select 1 from public.menu_lineas x where x.menu_id = m.id);

-- Texto que aparece en la ODS -> ficha de menu
insert into public.equivalencias_menu (texto_ods, menu_id, area, notas)
select v.texto, m.id, 'eventos', 'Creada automaticamente' from (values
  ('FINGER BUFFET OPCIÓN 1', 'Finger Opción 1'),
  ('FINGER BUFFET OPCIÓN 2', 'Finger Opción 2'),
  ('FINGER BUFFET OPCIÓN 3', 'Finger Opción 3'),
  ('FINGER BUFFET OPCIÓN 4', 'Finger Opción 4'),
  ('COCKTAIL GASTRONÓMICO 1', 'Cóctel gastronómico I'),
  ('CÓCTEL 1 EMPRESA NAVIDAD', 'Cóctel de Navidad I')
) as v(texto, menu)
join public.menus m on m.nombre = v.menu
on conflict (texto_ods) do nothing;

-- Comprobacion: debe salir 6 menus con su numero de lineas
select m.nombre, count(l.id) as lineas
from public.menus m left join public.menu_lineas l on l.menu_id = m.id
group by m.nombre order by m.nombre;
