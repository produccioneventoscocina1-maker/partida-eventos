// Datos iniciales de MESAS: recetas facilitadas y catálogo de elaboraciones (sin datos de clientes).
// Los carga el administrador desde la pestaña MESAS (no se ejecutan solos).
/* eslint-disable */
export const SEMILLA: any = {
 "recetas": [
  {
   "nombre": "Ensaladilla rusa cremosa",
   "rendimiento": null,
   "base_raciones": null,
   "pasos": "1. Cocer las patatas y las zanahorias enteras hasta que estén tiernas.\n2. Escurrir y enfriar completamente en cámara.\n3. Cocer los huevos durante 10 minutos y enfriar rápidamente en agua con hielo.\n4. Pelar y cortar los ingredientes en dados de 4-5 mm.\n5. Desmigar el atún.\n6. Mezclar todos los ingredientes con la sal y la pimienta.\n7. Incorporar la mayonesa poco a poco con movimientos envolventes.\n8. Tapar a piel y dejar reposar en cámara un mínimo de 2 horas.",
   "mise": null,
   "material": null,
   "conservacion": "Cámara, en frío. Reposo mínimo de 2 horas antes del servicio.",
   "montaje": "Ración: mínimo 180 g de ensaladilla por persona y 6 lonchas de mojama por persona.",
   "observaciones": "Rendimiento aproximado 1 kg. Las cantidades son de producto ya cocido. Si el rendimiento real no coincide con el kilogramo, se calcula con el peso real de los ingredientes.",
   "ingredientes": [
    {
     "nombre": "Patata cocida (agria o monalisa)",
     "cantidad": 400,
     "unidad": "g",
     "nota": null
    },
    {
     "nombre": "Mayonesa",
     "cantidad": 330,
     "unidad": "g",
     "nota": null
    },
    {
     "nombre": "Zanahoria cocida",
     "cantidad": 100,
     "unidad": "g",
     "nota": null
    },
    {
     "nombre": "Huevo cocido",
     "cantidad": 90,
     "unidad": "g",
     "nota": null
    },
    {
     "nombre": "Atún en conserva bien escurrido",
     "cantidad": 80,
     "unidad": "g",
     "nota": null
    },
    {
     "nombre": "Sal fina",
     "cantidad": 7.5,
     "unidad": "g",
     "nota": null
    },
    {
     "nombre": "Pimienta blanca o negra molida",
     "cantidad": 1,
     "unidad": "g",
     "nota": null
    }
   ]
  },
  {
   "nombre": "Reducción de Módena",
   "rendimiento": 700,
   "base_raciones": null,
   "pasos": "1. Mezclar el vinagre y el azúcar en frío.\n2. Llevar a fuego medio-alto hasta que rompa a hervir.\n3. Retirar la espuma superficial si aparece.\n4. Bajar a fuego medio-bajo y reducir sin tapar.\n5. Remover ocasionalmente.\n6. Retirar antes de alcanzar la densidad final, teniendo en cuenta que espesará al enfriarse.\n7. Enfriar y conservar en un biberón o recipiente limpio en cámara.",
   "mise": null,
   "material": "Biberón o recipiente limpio",
   "conservacion": "En biberón o recipiente limpio, en cámara.",
   "montaje": null,
   "observaciones": "Rendimiento estimado 600-800 g (se calcula con 700 g).",
   "ingredientes": [
    {
     "nombre": "Vinagre balsámico de Módena",
     "cantidad": 1700,
     "unidad": "g",
     "nota": null
    },
    {
     "nombre": "Azúcar blanco",
     "cantidad": 300,
     "unidad": "g",
     "nota": null
    }
   ]
  },
  {
   "nombre": "Ensalada de invierno con burrata y naranja",
   "rendimiento": null,
   "base_raciones": 1,
   "pasos": null,
   "mise": "1. Cortar la cebolla en juliana fina y sumergirla en agua con hielo durante 10 minutos.\n2. Escurrir y secar muy bien.\n3. Tostar las pipas de calabaza en sartén seca durante 1-2 minutos.\n4. Reservar en frío.",
   "material": null,
   "conservacion": "En frío.",
   "montaje": "Montaje de 1 plato:\n1. Mezclar la rúcula con la vinagreta justo antes del pase.\n2. Colocar la rúcula en el plato.\n3. Cortar la burrata por la mitad y colocarla sobre la rúcula.\n4. Añadir 6 gajos de naranja y 3 tomates cherry cortados por la mitad.\n5. Distribuir la cebolla morada.\n6. Añadir 8 g de pipas tostadas.\n7. Terminar con 10 g de reducción de Módena.\n8. Añadir sal en escamas y pimienta.",
   "observaciones": "Receta por 1 ración. Burrata fresca de 125-150 g escurrida.",
   "ingredientes": [
    {
     "nombre": "Burrata fresca (125-150 g escurrida)",
     "cantidad": 1,
     "unidad": "ud",
     "nota": null
    },
    {
     "nombre": "Rúcula limpia y seca",
     "cantidad": 50,
     "unidad": "g",
     "nota": null
    },
    {
     "nombre": "Gajos de naranja pelados a lo vivo",
     "cantidad": 6,
     "unidad": "ud",
     "nota": null
    },
    {
     "nombre": "Tomate cherry (cortado por la mitad)",
     "cantidad": 3,
     "unidad": "ud",
     "nota": null
    },
    {
     "nombre": "Cebolla morada en juliana fina",
     "cantidad": 20,
     "unidad": "g",
     "nota": null
    },
    {
     "nombre": "Pipas de calabaza peladas",
     "cantidad": 8,
     "unidad": "g",
     "nota": null
    },
    {
     "nombre": "Vinagreta de arce",
     "cantidad": 15,
     "unidad": "g",
     "nota": null
    },
    {
     "nombre": "Reducción de Módena",
     "cantidad": 10,
     "unidad": "g",
     "nota": null
    },
    {
     "nombre": "Sal en escamas",
     "cantidad": null,
     "unidad": "g",
     "nota": "Al gusto"
    },
    {
     "nombre": "Pimienta negra recién molida",
     "cantidad": null,
     "unidad": "g",
     "nota": "Al gusto"
    }
   ]
  },
  {
   "nombre": "Vinagreta de arce",
   "rendimiento": 506,
   "base_raciones": null,
   "pasos": "1. Introducir todos los ingredientes excepto el aceite en un vaso batidor.\n2. Triturar durante 15 segundos.\n3. Incorporar el aceite poco a poco en hilo fino mientras se bate.\n4. Emulsionar hasta conseguir una textura ligada y cremosa.\n5. Introducir en un biberón y conservar en cámara.\n6. Agitar antes de cada servicio.",
   "mise": null,
   "material": "Vaso batidor, biberón",
   "conservacion": "En biberón, en cámara. Agitar antes de cada servicio.",
   "montaje": null,
   "observaciones": "Rendimiento aproximado 506 g.",
   "ingredientes": [
    {
     "nombre": "Aceite de oliva suave",
     "cantidad": 280,
     "unidad": "g",
     "nota": null
    },
    {
     "nombre": "Vinagre de manzana",
     "cantidad": 100,
     "unidad": "g",
     "nota": null
    },
    {
     "nombre": "Jarabe de arce puro",
     "cantidad": 75,
     "unidad": "g",
     "nota": null
    },
    {
     "nombre": "Mostaza antigua",
     "cantidad": 30,
     "unidad": "g",
     "nota": null
    },
    {
     "nombre": "Zumo de limón",
     "cantidad": 15,
     "unidad": "g",
     "nota": null
    },
    {
     "nombre": "Sal fina",
     "cantidad": 5,
     "unidad": "g",
     "nota": null
    },
    {
     "nombre": "Pimienta negra molida",
     "cantidad": 1,
     "unidad": "g",
     "nota": null
    }
   ]
  }
 ],
 "elaboraciones": [
  {
   "nombre": "Crema de puerros con setas salteadas",
   "categoria": "coctel",
   "tipo_plato": null,
   "temperatura": null,
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [
    {
     "nombre": "Crema de puerros y setas salteadas",
     "por_persona": 90,
     "unidad": "g"
    },
    {
     "nombre": "Setas salteadas",
     "por_persona": 15,
     "unidad": "g"
    }
   ],
   "alias": [
    "crema de puerros"
   ],
   "titulo_hoja": "Crema de puerros"
  },
  {
   "nombre": "Panipuri relleno de tartar de atún",
   "categoria": "coctel",
   "tipo_plato": null,
   "temperatura": null,
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [
    {
     "nombre": "Atún rojo",
     "por_persona": 25,
     "unidad": "g"
    },
    {
     "nombre": "Panipuri",
     "por_persona": 1,
     "unidad": "ud"
    },
    {
     "nombre": "Wasabi - Yuzu",
     "por_persona": 5,
     "unidad": "g"
    },
    {
     "nombre": "Aguacate en cubitos",
     "por_persona": 10,
     "unidad": "g"
    }
   ],
   "alias": [
    "panipuri",
    "tartar de atun"
   ],
   "titulo_hoja": "Tartar de Atún"
  },
  {
   "nombre": "Brocheta de langostino con arroz verde y alioli de kimchi",
   "categoria": "coctel",
   "tipo_plato": null,
   "temperatura": null,
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [
    {
     "nombre": "Brocheta Langostino verde",
     "por_persona": 1,
     "unidad": "ud"
    },
    {
     "nombre": "Alioli de kimchi",
     "por_persona": 5,
     "unidad": "g"
    }
   ],
   "alias": [
    "brochetas de langostinos",
    "brocheta de langostino"
   ],
   "titulo_hoja": "Langostino verde"
  },
  {
   "nombre": "Mini tortilla de cebolla caramelizada y jamón ibérico",
   "categoria": "coctel",
   "tipo_plato": null,
   "temperatura": null,
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [
    {
     "nombre": "Mini tortilla de cebolla caramelizada",
     "por_persona": 1,
     "unidad": "ud"
    },
    {
     "nombre": "Jamón en brunoise",
     "por_persona": 5,
     "unidad": "g"
    }
   ],
   "alias": [
    "mini tortilla",
    "tortilla de cebolla caramelizada"
   ],
   "titulo_hoja": "Mini Tortilla"
  },
  {
   "nombre": "Panipuri relleno de tartar de atún (Menú IV)",
   "categoria": "coctel",
   "tipo_plato": null,
   "temperatura": null,
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [
    {
     "nombre": "Atún rojo",
     "por_persona": 30,
     "unidad": "g"
    },
    {
     "nombre": "Panipuri",
     "por_persona": 1,
     "unidad": "ud"
    },
    {
     "nombre": "Wasabi - Yuzu",
     "por_persona": 5,
     "unidad": "g"
    },
    {
     "nombre": "Aguacate en cubitos",
     "por_persona": 10,
     "unidad": "g"
    }
   ],
   "alias": [
    "panipuri menu iv"
   ],
   "titulo_hoja": "Tartar de Atún"
  },
  {
   "nombre": "Crema de puerros con setas salteadas (Menú IV)",
   "categoria": "coctel",
   "tipo_plato": null,
   "temperatura": null,
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [
    {
     "nombre": "Crema de puerros",
     "por_persona": 90,
     "unidad": "g"
    },
    {
     "nombre": "Setas salteadas",
     "por_persona": 15,
     "unidad": "g"
    }
   ],
   "alias": [
    "crema de puerros menu iv"
   ],
   "titulo_hoja": "Crema de puerros"
  },
  {
   "nombre": "Tartaleta de pisto y mejillón en su salsa",
   "categoria": "coctel",
   "tipo_plato": null,
   "temperatura": null,
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [
    {
     "nombre": "Mini tartaletas",
     "por_persona": 1,
     "unidad": "ud"
    },
    {
     "nombre": "Pisto",
     "por_persona": 8,
     "unidad": "g"
    },
    {
     "nombre": "Mejillon en su salsa",
     "por_persona": 1,
     "unidad": "ud"
    },
    {
     "nombre": "Emulsión de salsa escabeche",
     "por_persona": 2,
     "unidad": "g"
    },
    {
     "nombre": "Perlas de yuku - limón",
     "por_persona": 2,
     "unidad": "g"
    },
    {
     "nombre": "Micro-germinados cilantro",
     "por_persona": 1,
     "unidad": "ud"
    }
   ],
   "alias": [
    "tartaletas de mantequilla",
    "tartaleta"
   ],
   "titulo_hoja": "Mini tartaletas"
  },
  {
   "nombre": "Tataki de atún sobre puré de wasabi y cebolla encurtida",
   "categoria": "coctel",
   "tipo_plato": null,
   "temperatura": null,
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [
    {
     "nombre": "Atún rojo",
     "por_persona": 40,
     "unidad": "g"
    },
    {
     "nombre": "Pure de patata wasabi",
     "por_persona": 20,
     "unidad": "g"
    },
    {
     "nombre": "Cebolla roja encurtida",
     "por_persona": 4,
     "unidad": "g"
    },
    {
     "nombre": "Salsa de Tataki",
     "por_persona": 3,
     "unidad": "g"
    },
    {
     "nombre": "Micro-germinados cilantro",
     "por_persona": 1,
     "unidad": "ud"
    }
   ],
   "alias": [
    "tataki de atun"
   ],
   "titulo_hoja": "Tataki Atún"
  },
  {
   "nombre": "Crema de calabaza con almendras tostadas y juliana de jamón",
   "categoria": "coctel",
   "tipo_plato": null,
   "temperatura": null,
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [
    {
     "nombre": "Crema de calabaza",
     "por_persona": 90,
     "unidad": "g"
    },
    {
     "nombre": "Almendras tostadas",
     "por_persona": 5,
     "unidad": "g"
    },
    {
     "nombre": "Juliana de jamón",
     "por_persona": 5,
     "unidad": "g"
    }
   ],
   "alias": [
    "crema de calabaza"
   ],
   "titulo_hoja": "Crema de calabaza"
  },
  {
   "nombre": "Crema de setas con portobellos",
   "categoria": "coctel",
   "tipo_plato": null,
   "temperatura": null,
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [
    {
     "nombre": "Crema de setas con portobellos",
     "por_persona": 90,
     "unidad": "g"
    }
   ],
   "alias": [
    "crema de setas"
   ],
   "titulo_hoja": "Crema de setas con portobellos"
  },
  {
   "nombre": "Trío de croquetas (carabineros, huevos estrellados, jamón ibérico)",
   "categoria": "coctel",
   "tipo_plato": null,
   "temperatura": null,
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [
    {
     "nombre": "Carabineros",
     "por_persona": 1.5,
     "unidad": "ud"
    },
    {
     "nombre": "Huevos estrellados",
     "por_persona": 1.5,
     "unidad": "ud"
    },
    {
     "nombre": "Jamón ibérico",
     "por_persona": 1.5,
     "unidad": "ud"
    }
   ],
   "alias": [
    "trio de croquetas"
   ],
   "titulo_hoja": "Trío de Croquetas"
  },
  {
   "nombre": "Salpicón de pulpo con caviar de yuzu",
   "categoria": "coctel",
   "tipo_plato": null,
   "temperatura": null,
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [
    {
     "nombre": "Salpicon de Pulpo",
     "por_persona": 40,
     "unidad": "g"
    },
    {
     "nombre": "Perlas de Yuzu (Decoración)",
     "por_persona": 6,
     "unidad": "g"
    }
   ],
   "alias": [
    "salpicon de pulpo"
   ],
   "titulo_hoja": "Salpicon"
  },
  {
   "nombre": "Regañá con ceviche de corvina y micro greens",
   "categoria": "coctel",
   "tipo_plato": null,
   "temperatura": null,
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [
    {
     "nombre": "Regañada",
     "por_persona": 1,
     "unidad": "ud"
    },
    {
     "nombre": "Ceviche de corvina",
     "por_persona": 35,
     "unidad": "g"
    },
    {
     "nombre": "Microgerminado",
     "por_persona": 1,
     "unidad": "ud"
    }
   ],
   "alias": [
    "reganada con ceviche",
    "regana con ceviche"
   ],
   "titulo_hoja": "Ceviche"
  },
  {
   "nombre": "Ensaladilla con mojama",
   "categoria": "entrante",
   "tipo_plato": "trinchero",
   "temperatura": "frio",
   "receta": "Ensaladilla rusa cremosa",
   "racion": 180,
   "racion_unidad": "g",
   "componentes": [
    {
     "nombre": "Mojama (lonchas)",
     "por_persona": 6,
     "unidad": "ud"
    }
   ],
   "alias": [
    "ensaladilla"
   ],
   "titulo_hoja": null
  },
  {
   "nombre": "Ensalada de invierno con burrata",
   "categoria": "entrante",
   "tipo_plato": "trinchero",
   "temperatura": "frio",
   "receta": "Ensalada de invierno con burrata y naranja",
   "racion": 1,
   "racion_unidad": "racion",
   "componentes": [],
   "alias": [
    "ensalada de invierno"
   ],
   "titulo_hoja": null
  },
  {
   "nombre": "Canelón de pularda y pimienta de Jamaica con salsa de naranja",
   "categoria": "entrante",
   "tipo_plato": "sombrero",
   "temperatura": "caliente",
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [],
   "alias": [
    "canelon de pularda",
    "canelon"
   ],
   "titulo_hoja": null
  },
  {
   "nombre": "Solomillo de vaca con shiitake y milhojas de patata",
   "categoria": "principal",
   "tipo_plato": "trinchero",
   "temperatura": "caliente",
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [],
   "alias": [
    "solomillo de vaca",
    "solomillo"
   ],
   "titulo_hoja": null
  },
  {
   "nombre": "Suprema de merluza con salteado mediterráneo y salsa de limón",
   "categoria": "principal",
   "tipo_plato": "trinchero",
   "temperatura": "caliente",
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [],
   "alias": [
    "suprema de merluza",
    "merluza"
   ],
   "titulo_hoja": null
  },
  {
   "nombre": "Suprema de corvina con alcachofas asadas y puerros confit",
   "categoria": "principal",
   "tipo_plato": "trinchero",
   "temperatura": "caliente",
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [],
   "alias": [
    "suprema de corvina",
    "corvina"
   ],
   "titulo_hoja": null
  },
  {
   "nombre": "Lingote de cochinillo desmigado con puré de coliflor ahumado",
   "categoria": "principal",
   "tipo_plato": "trinchero",
   "temperatura": "caliente",
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [],
   "alias": [
    "lingote de cochinillo",
    "cochinillo"
   ],
   "titulo_hoja": null
  },
  {
   "nombre": "Confit de pato con ragout de patatas y cebollas",
   "categoria": "principal",
   "tipo_plato": "sombrero",
   "temperatura": "caliente",
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [],
   "alias": [
    "confit de pato",
    "confitado de pato"
   ],
   "titulo_hoja": null
  },
  {
   "nombre": "Suprema de bacalao al pil pil con pimientos asados",
   "categoria": "principal",
   "tipo_plato": "sombrero",
   "temperatura": "caliente",
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [],
   "alias": [
    "suprema de bacalao",
    "bacalao al pil pil"
   ],
   "titulo_hoja": null
  },
  {
   "nombre": "Árbol de Navidad",
   "categoria": "postre",
   "tipo_plato": "triangular",
   "temperatura": "servicio",
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [],
   "alias": [
    "arbol de navidad"
   ],
   "titulo_hoja": null
  },
  {
   "nombre": "Dulces navideños",
   "categoria": "postre",
   "tipo_plato": "triangular",
   "temperatura": "servicio",
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [],
   "alias": [
    "dulces navidenos"
   ],
   "titulo_hoja": null
  },
  {
   "nombre": "Tronco de Navidad cubierto de trufa",
   "categoria": "postre",
   "tipo_plato": "triangular",
   "temperatura": "servicio",
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [],
   "alias": [
    "tronco de navidad"
   ],
   "titulo_hoja": null
  },
  {
   "nombre": "Calamares a la romana (infantil)",
   "categoria": "infantil",
   "tipo_plato": null,
   "temperatura": null,
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [
    {
     "nombre": "Calamares a la romana",
     "por_persona": 2,
     "unidad": "ud"
    }
   ],
   "alias": [
    "calamares a la romana"
   ],
   "titulo_hoja": null
  },
  {
   "nombre": "Croquetas de jamón (infantil)",
   "categoria": "infantil",
   "tipo_plato": null,
   "temperatura": null,
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [
    {
     "nombre": "Croquetas de jamón",
     "por_persona": 3,
     "unidad": "ud"
    }
   ],
   "alias": [
    "croquetas de jamon"
   ],
   "titulo_hoja": null
  },
  {
   "nombre": "Cuñas de queso (infantil)",
   "categoria": "infantil",
   "tipo_plato": null,
   "temperatura": null,
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [
    {
     "nombre": "Cuñas de queso",
     "por_persona": 4,
     "unidad": "ud"
    }
   ],
   "alias": [
    "cunas de queso"
   ],
   "titulo_hoja": null
  },
  {
   "nombre": "Nuggets de pollo (infantil)",
   "categoria": "infantil",
   "tipo_plato": null,
   "temperatura": null,
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [
    {
     "nombre": "Nuggets de pollo",
     "por_persona": 3,
     "unidad": "ud"
    }
   ],
   "alias": [
    "nuggets de pollo"
   ],
   "titulo_hoja": null
  },
  {
   "nombre": "Chuletitas de cordero con patatas fritas (infantil)",
   "categoria": "infantil",
   "tipo_plato": null,
   "temperatura": null,
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [
    {
     "nombre": "Chuletitas de cordero",
     "por_persona": 5,
     "unidad": "ud"
    },
    {
     "nombre": "Patatas fritas",
     "por_persona": 100,
     "unidad": "g"
    }
   ],
   "alias": [
    "chuletitas de cordero"
   ],
   "titulo_hoja": null
  },
  {
   "nombre": "Plato de jamón y lomo (infantil)",
   "categoria": "infantil",
   "tipo_plato": null,
   "temperatura": null,
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [],
   "alias": [
    "plato de jamon y lomo"
   ],
   "titulo_hoja": null
  },
  {
   "nombre": "Estación de hamburguesas (infantil)",
   "categoria": "infantil",
   "tipo_plato": null,
   "temperatura": null,
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [],
   "alias": [
    "estacion de hamburguesas"
   ],
   "titulo_hoja": null
  },
  {
   "nombre": "Helados de chocolate y fresa (infantil)",
   "categoria": "infantil",
   "tipo_plato": null,
   "temperatura": null,
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [
    {
     "nombre": "Bola de helado de chocolate",
     "por_persona": 1,
     "unidad": "ud"
    },
    {
     "nombre": "Bola de helado de fresa",
     "por_persona": 1,
     "unidad": "ud"
    }
   ],
   "alias": [
    "helados de chocolate"
   ],
   "titulo_hoja": null
  },
  {
   "nombre": "Tarta de chocolate (infantil)",
   "categoria": "infantil",
   "tipo_plato": null,
   "temperatura": null,
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [],
   "alias": [
    "tarta de chocolate"
   ],
   "titulo_hoja": null
  },
  {
   "nombre": "Brownie (infantil)",
   "categoria": "infantil",
   "tipo_plato": null,
   "temperatura": null,
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [
    {
     "nombre": "Brownie (trozo)",
     "por_persona": 1,
     "unidad": "ud"
    }
   ],
   "alias": [
    "brownie"
   ],
   "titulo_hoja": null
  },
  {
   "nombre": "Brocheta de langostino con arroz verde y alioli de kimchi (Menú I)",
   "categoria": "coctel",
   "tipo_plato": null,
   "temperatura": null,
   "receta": null,
   "racion": null,
   "racion_unidad": null,
   "componentes": [
    {
     "nombre": "Brocheta Langostino verde",
     "por_persona": 1,
     "unidad": "ud"
    },
    {
     "nombre": "Mayo -kimchi",
     "por_persona": 5,
     "unidad": "g"
    }
   ],
   "alias": [
    "brocheta menu i"
   ],
   "titulo_hoja": "Langostino verde"
  }
 ]
};
