'use strict';
/* Zone grandi: [regione, [nome, latitudine, longitudine], ...]. I punti sono sulla costa. */
const AREAS=[
['Liguria',['La Spezia',44.07,9.85],['Genova',44.39,8.93],['Savona',44.30,8.49],['Imperia',43.87,8.02]],
['Toscana',['Massa e Carrara',44.03,10.04],['Viareggio',43.86,10.23],['Pisa',43.67,10.27],['Livorno',43.54,10.30],['Isola d’Elba',42.82,10.33],['Grosseto',42.72,10.98]],
['Lazio',['Civitavecchia',42.09,11.79],['Roma, Ostia',41.73,12.27],['Latina',41.39,12.88],['Gaeta',41.21,13.57]],
['Campania',['Caserta, Castel Volturno',41.03,13.93],['Napoli',40.83,14.25],['Salerno',40.67,14.76]],
['Basilicata',['Maratea',39.99,15.71],['Metaponto',40.36,16.83]],
['Calabria',['Cosenza, Paola',39.36,16.03],['Vibo Valentia',38.72,16.13],['Reggio Calabria',38.11,15.64],['Catanzaro',38.82,16.63],['Crotone',39.08,17.13]],
['Sicilia',['Messina',38.19,15.56],['Catania',37.50,15.10],['Siracusa',37.06,15.30],['Ragusa',36.78,14.55],['Gela',37.06,14.25],['Agrigento',37.27,13.58],['Trapani',38.02,12.50],['Palermo',38.13,13.37]],
['Sardegna',['Cagliari',39.21,9.12],['Oristano',39.90,8.50],['Alghero',40.56,8.31],['Olbia',40.92,9.52],['Orosei',40.38,9.72]],
['Puglia',['Foggia, Manfredonia',41.63,15.92],['Barletta',41.32,16.29],['Bari',41.13,16.87],['Brindisi',40.64,17.95],['Lecce, Otranto',40.15,18.49],['Taranto',40.47,17.23]],
['Molise',['Termoli',42.00,15.00]],
['Abruzzo',['Teramo, Giulianova',42.75,13.97],['Pescara',42.47,14.22],['Chieti, Ortona',42.35,14.40]],
['Marche',['Pesaro',43.92,12.91],['Ancona',43.62,13.51],['Macerata, Civitanova',43.31,13.73],['Fermo, Porto San Giorgio',43.18,13.80],['San Benedetto del Tronto',42.95,13.88]],
['Emilia-Romagna',['Ferrara, Comacchio',44.67,12.25],['Ravenna',44.49,12.29],['Cesenatico',44.20,12.40],['Rimini',44.07,12.58]],
['Veneto',['Venezia',45.42,12.38],['Rovigo, Porto Tolle',44.95,12.45]],
['Friuli-Venezia Giulia',['Lignano',45.69,13.14],['Grado',45.68,13.39],['Trieste',45.65,13.76]]
].flatMap(([reg,...z])=>z.map(([n,lat,lon])=>({id:n==='La Spezia'?'laspezia':'a-'+n.toLowerCase().replace(/[^a-z]+/g,'-'),n:n.split(',')[0],full:n,reg,lat,lon,area:true})));
