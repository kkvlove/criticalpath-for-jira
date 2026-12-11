// Demo dataset: 33-task high-speed rail viaduct programme (from SiteGraph).
export const DEMO_PROJECT = {
  "description": "Six-pier elevated viaduct section: bored piles, pile caps, pier shafts, precast box girders, deck and track slab.",
  "location": "Weifang, Shandong, China",
  "name": "Weisu High-Speed Rail Viaduct, Section K12+300–K15+800",
  "start_date": "2026-09-01"
};
export const DEMO_TASKS = [
  {
    "id": "T01",
    "name": "Site survey and setting out",
    "dur": 5,
    "depends_on": [],
    "status": "done",
    "crew": "Survey crew",
    "phase": "Site preparation"
  },
  {
    "id": "T02",
    "name": "Access road and site compound",
    "dur": 10,
    "depends_on": [
      "T01"
    ],
    "status": "done",
    "crew": "Earthworks crew",
    "phase": "Site preparation"
  },
  {
    "id": "T03",
    "name": "Batching plant setup",
    "dur": 7,
    "depends_on": [
      "T02"
    ],
    "status": "done",
    "crew": "Earthworks crew",
    "phase": "Site preparation"
  },
  {
    "id": "T04",
    "name": "Trial pile and load test",
    "dur": 12,
    "depends_on": [
      "T03"
    ],
    "status": "done",
    "crew": "Piling crew A",
    "phase": "Site preparation"
  },
  {
    "id": "T05",
    "name": "P1 bored piles (8 piles)",
    "dur": 18,
    "depends_on": [
      "T04"
    ],
    "status": "done",
    "crew": "Piling crew A",
    "phase": "Pile foundations"
  },
  {
    "id": "T06",
    "name": "P1 pile cap",
    "dur": 12,
    "depends_on": [
      "T05"
    ],
    "status": "done",
    "crew": "Rebar and formwork crew",
    "phase": "Pile caps and piers"
  },
  {
    "id": "T07",
    "name": "P1 pier shaft",
    "dur": 20,
    "depends_on": [
      "T06"
    ],
    "status": "delayed",
    "crew": "Rebar and formwork crew",
    "phase": "Pile caps and piers"
  },
  {
    "id": "T08",
    "name": "P1 box girder erection",
    "dur": 25,
    "depends_on": [
      "T07"
    ],
    "status": "planned",
    "crew": "Girder erection crew",
    "phase": "Box girders"
  },
  {
    "id": "T09",
    "name": "P2 bored piles (8 piles)",
    "dur": 18,
    "depends_on": [
      "T04"
    ],
    "status": "done",
    "crew": "Piling crew A",
    "phase": "Pile foundations"
  },
  {
    "id": "T10",
    "name": "P2 pile cap",
    "dur": 12,
    "depends_on": [
      "T09"
    ],
    "status": "in-progress",
    "crew": "Rebar and formwork crew",
    "phase": "Pile caps and piers"
  },
  {
    "id": "T11",
    "name": "P2 pier shaft",
    "dur": 20,
    "depends_on": [
      "T10"
    ],
    "status": "planned",
    "crew": "Rebar and formwork crew",
    "phase": "Pile caps and piers"
  },
  {
    "id": "T12",
    "name": "P2 box girder erection",
    "dur": 25,
    "depends_on": [
      "T11"
    ],
    "status": "planned",
    "crew": "Girder erection crew",
    "phase": "Box girders"
  },
  {
    "id": "T13",
    "name": "P3 bored piles (8 piles)",
    "dur": 18,
    "depends_on": [
      "T04"
    ],
    "status": "in-progress",
    "crew": "Piling crew B",
    "phase": "Pile foundations"
  },
  {
    "id": "T14",
    "name": "P3 pile cap",
    "dur": 12,
    "depends_on": [
      "T13"
    ],
    "status": "planned",
    "crew": "Rebar and formwork crew",
    "phase": "Pile caps and piers"
  },
  {
    "id": "T15",
    "name": "P3 pier shaft",
    "dur": 20,
    "depends_on": [
      "T14"
    ],
    "status": "planned",
    "crew": "Rebar and formwork crew",
    "phase": "Pile caps and piers"
  },
  {
    "id": "T16",
    "name": "P3 box girder erection",
    "dur": 25,
    "depends_on": [
      "T15"
    ],
    "status": "planned",
    "crew": "Girder erection crew",
    "phase": "Box girders"
  },
  {
    "id": "T17",
    "name": "P4 bored piles (8 piles, hard ground)",
    "dur": 20,
    "depends_on": [
      "T04"
    ],
    "status": "planned",
    "crew": "Piling crew A",
    "phase": "Pile foundations"
  },
  {
    "id": "T18",
    "name": "P4 pile cap",
    "dur": 12,
    "depends_on": [
      "T17"
    ],
    "status": "planned",
    "crew": "Rebar and formwork crew",
    "phase": "Pile caps and piers"
  },
  {
    "id": "T19",
    "name": "P4 pier shaft",
    "dur": 20,
    "depends_on": [
      "T18"
    ],
    "status": "planned",
    "crew": "Rebar and formwork crew",
    "phase": "Pile caps and piers"
  },
  {
    "id": "T20",
    "name": "P4 box girder erection",
    "dur": 25,
    "depends_on": [
      "T19"
    ],
    "status": "planned",
    "crew": "Girder erection crew",
    "phase": "Box girders"
  },
  {
    "id": "T21",
    "name": "P5 bored piles (8 piles, hard ground)",
    "dur": 20,
    "depends_on": [
      "T04"
    ],
    "status": "planned",
    "crew": "Piling crew B",
    "phase": "Pile foundations"
  },
  {
    "id": "T22",
    "name": "P5 pile cap",
    "dur": 12,
    "depends_on": [
      "T21"
    ],
    "status": "planned",
    "crew": "Rebar and formwork crew",
    "phase": "Pile caps and piers"
  },
  {
    "id": "T23",
    "name": "P5 pier shaft",
    "dur": 20,
    "depends_on": [
      "T22"
    ],
    "status": "planned",
    "crew": "Rebar and formwork crew",
    "phase": "Pile caps and piers"
  },
  {
    "id": "T24",
    "name": "P5 box girder erection",
    "dur": 25,
    "depends_on": [
      "T23"
    ],
    "status": "planned",
    "crew": "Girder erection crew",
    "phase": "Box girders"
  },
  {
    "id": "T25",
    "name": "P6 bored piles (8 piles, hard ground)",
    "dur": 20,
    "depends_on": [
      "T04"
    ],
    "status": "planned",
    "crew": "Piling crew B",
    "phase": "Pile foundations"
  },
  {
    "id": "T26",
    "name": "P6 pile cap",
    "dur": 12,
    "depends_on": [
      "T25"
    ],
    "status": "planned",
    "crew": "Rebar and formwork crew",
    "phase": "Pile caps and piers"
  },
  {
    "id": "T27",
    "name": "P6 pier shaft",
    "dur": 20,
    "depends_on": [
      "T26"
    ],
    "status": "planned",
    "crew": "Rebar and formwork crew",
    "phase": "Pile caps and piers"
  },
  {
    "id": "T28",
    "name": "P6 box girder erection",
    "dur": 25,
    "depends_on": [
      "T27"
    ],
    "status": "planned",
    "crew": "Girder erection crew",
    "phase": "Box girders"
  },
  {
    "id": "T29",
    "name": "Deck waterproofing and parapets",
    "dur": 15,
    "depends_on": [
      "T08",
      "T12",
      "T16",
      "T20",
      "T24",
      "T28"
    ],
    "status": "planned",
    "crew": "Earthworks crew",
    "phase": "Deck and track"
  },
  {
    "id": "T30",
    "name": "Track slab installation",
    "dur": 20,
    "depends_on": [
      "T29"
    ],
    "status": "planned",
    "crew": "Track crew",
    "phase": "Deck and track"
  },
  {
    "id": "T31",
    "name": "Catenary masts and rails",
    "dur": 14,
    "depends_on": [
      "T30"
    ],
    "status": "planned",
    "crew": "Track crew",
    "phase": "Deck and track"
  },
  {
    "id": "T32",
    "name": "Systems testing and commissioning",
    "dur": 18,
    "depends_on": [
      "T31"
    ],
    "status": "planned",
    "crew": "Track crew",
    "phase": "Deck and track"
  },
  {
    "id": "T33",
    "name": "Handover and documentation",
    "dur": 10,
    "depends_on": [
      "T32"
    ],
    "status": "planned",
    "crew": "Survey crew",
    "phase": "Deck and track"
  }
];
