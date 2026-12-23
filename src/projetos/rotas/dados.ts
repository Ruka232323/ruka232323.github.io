import { lerEntregas } from './csv'
import type { Problema, Rotas } from './tipos'

/** Localidades reais da região Centro, com coordenadas aproximadas do OpenStreetMap. Destinatários e encomendas são fictícios. */
export const exemploCsv = `id;destinatario;localidade;latitude;longitude;peso_kg;descarga_min;abre;fecha
E01;Hotel;Vila Nova de Poiares;40.211;-8.259;35;16;08:00;18:00
E02;Livraria;Oliveira do Hospital;40.360;-7.862;55;10;14:00;18:00
E03;Clínica;Pereira;40.186;-8.585;125;10;09:00;12:30
E04;Escola;Mira;40.428;-8.737;55;14;09:00;13:00
E05;Mercearia;Paião;40.068;-8.805;60;10;09:00;13:00
E06;Escola;Cantanhede;40.346;-8.594;120;12;10:00;12:00
E07;Escola;Vagos;40.554;-8.681;60;10;14:00;17:00
E08;Clínica;Pombal;39.916;-8.628;60;10;10:00;12:00
E09;Farmácia;Mealhada;40.378;-8.452;20;10;08:00;18:00
E10;Oficina;Taveiro;40.206;-8.500;50;8;09:00;13:00
E11;Papelaria;Ílhavo;40.600;-8.667;75;14;10:00;12:00
E12;Escola;Anadia;40.443;-8.436;90;8;10:00;12:00
E13;Escola;Avelar;39.924;-8.358;140;8;08:00;13:00
E14;Livraria;Febres;40.401;-8.630;35;6;08:00;18:00
E15;Papelaria;Arganil;40.220;-7.981;120;10;14:00;18:00
E16;Clínica;Penacova;40.270;-8.281;60;6;08:00;18:00
E17;Farmácia;Louriçal;40.003;-8.739;50;14;09:00;12:30
E18;Farmácia;Coimbra;40.211;-8.429;80;16;08:00;13:00
E19;Livraria;Aveiro;40.640;-8.654;95;12;14:00;17:00
E20;Papelaria;Souselas;40.286;-8.426;45;8;09:00;12:30
E21;Padaria;Ansião;39.911;-8.436;115;14;14:00;18:00
E22;Loja de ferragens;Miranda do Corvo;40.094;-8.334;115;10;08:00;18:00
E23;Oficina;Carregal do Sal;40.433;-8.003;20;16;14:00;17:00
E24;Mercearia;Oliveira do Bairro;40.514;-8.493;115;6;09:00;12:30
E25;Florista;Quiaios;40.215;-8.850;120;10;08:30;11:00
E26;Clínica;Castanheira de Pera;40.005;-8.209;135;14;09:00;12:30
E27;Escola;Pampilhosa;40.338;-8.431;25;10;08:00;18:00
E28;Oficina;Águeda;40.595;-8.416;95;10;11:00;15:00
E29;Oficina;Penela;40.029;-8.390;140;16;08:30;11:00
E30;Clínica;Alfarelos;40.165;-8.635;55;10;08:00;13:00
E31;Escola;Curia;40.425;-8.456;130;14;14:00;18:00
E32;Escola;Figueira da Foz;40.149;-8.856;45;14;10:00;12:00
E33;Padaria;Tocha;40.313;-8.754;55;6;08:00;18:00
E34;Livraria;Semide;40.160;-8.336;80;10;10:00;12:00
E35;Livraria;Tábua;40.360;-8.028;75;10;14:00;17:00
E36;Loja de ferragens;Góis;40.155;-8.110;135;8;10:00;12:00
E37;Loja de ferragens;Soure;40.060;-8.626;30;8;11:00;15:00
E38;Restaurante;Ceira;40.172;-8.391;95;8;14:00;18:00
E39;Livraria;Santa Comba Dão;40.396;-8.130;95;12;14:00;18:00
E40;Papelaria;Mortágua;40.397;-8.229;75;16;09:00;12:30
E41;Papelaria;Lousã;40.111;-8.246;45;8;08:00;18:00
E42;Papelaria;Arazede;40.282;-8.652;130;6;10:00;12:00
E43;Hotel;Figueiró dos Vinhos;39.902;-8.275;90;8;08:00;18:00
E44;Hotel;Condeixa-a-Nova;40.114;-8.499;60;14;08:30;11:00
E45;Padaria;Montemor-o-Velho;40.173;-8.685;100;16;09:00;13:00
`

export const inicial = (): Problema => ({
  armazem: { nome: 'armazém de Coimbra', lat: 40.245, lng: -8.437 },
  entregas: lerEntregas(exemploCsv).entregas,
  carrinhas: [1, 2, 3, 4].map((n) => ({ nome: `Carrinha ${n}`, capacidade: 950, inicio: 480, fim: 1050 })),
  parametros: { custoKm: 0.35, custoHora: 9, fatorEstrada: 1.3, pausa: 60, maxSeguido: 300 },
  fixas: {},
})
/** Resultado do otimizador para o exemplo, para a página abrir com rotas feitas. Um teste confirma que é válido. */
export const rotasIniciais: Rotas = [[19,13,5,11,23,27,39,38,34,22,1,14],[9,2,29,41,32,3,10,18,6,30,8,26],[43,44,24,31,4,16,7,36,20,21,37,0,15],[28,12,42,25,35,40,33,17]]
