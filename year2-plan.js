'use strict';
// User-provided Year 2 activity descriptions; folder names match the private configuration. No Drive IDs or realisation data.
const WAVES_YEAR_TWO={
  "objectives": {
    "1": "Coastal CSOs and communities embody gender equality and social inclusion (GESI) principles as foundational pillars in their governance frameworks, driving the transformation of gender and social norms.",
    "2": "Empower women fishers by enhancing their knowledge, attitudes, and skills on entrepreneurship and sustainable production techniques, enabling them to implement innovative solutions that promote inclusive and ecologically sustainable livelihoods.",
    "3": "Establish an enabling environment for women fishers through supportive policies and programs that improve access to information and training, financing, market linkages, and technology."
  },
  "entries": [
    {
      "key": "A1.1.2",
      "name": "1.1.2 Training of Trainers (ToT) of community gender awareness facilitators",
      "code": "A1.1.2",
      "outcome": "1",
      "activityTitle": "Activity 1.1.2. Training of Trainers (ToT) of community gender awareness facilitators."
    },
    {
      "key": "A1.1.3",
      "name": "1.1.3 Organisation of GESI awareness raising and positive masculinity sessions (for men) in 6 regencies",
      "code": "A1.1.3",
      "outcome": "1",
      "activityTitle": "Activity 1.1.3. Organisation of GESI awareness raising and positive masculinity sessions (for men) in 6 regencies"
    },
    {
      "key": "A1.2.1",
      "name": "1.2.1 Family development sessions for fisher families",
      "code": "A1.2.1",
      "outcome": "1",
      "activityTitle": "Activity 1.2.1. Family development sessions for fisher families to discuss and challenge traditional gender roles, promote shared responsibilities within the household, and empower women as decision-makers in the family and community"
    },
    {
      "key": "A2.1.1",
      "name": "2.1.1 Implementation of Building Resilience trajectory for CSOs",
      "code": "A2.1.1",
      "outcome": "2",
      "activityTitle": "Activity 2.1.1. Implementation of ‘Building Resilience trajectory’ for CSOs, including climate risk assessments and formulating effective adaptation strategies to enhance the resilience of their members"
    },
    {
      "key": "A2.1.2",
      "name": "2.1.2 Supporting CSOs to deliver services on sustainable fishery practices for women fishers",
      "code": "A2.1.2",
      "outcome": "2",
      "activityTitle": "Activity 2.1.2. Supporting CSOs to deliver services on sustainable fishery practices for women fishers (Training on sustainable fishery practices for women fishers)"
    },
    {
      "key": "A2.1.3",
      "name": "2.1.3 Supporting CSOs to deliver services on sustainable seaweed farming, including processing and value addition",
      "code": "A2.1.3",
      "outcome": "2",
      "activityTitle": "Activity 2.1.3. Supporting CSOs to deliver services on sustainable seaweed farming, including processing and value addition (Training on sustainable seaweed farming, including processing and value addition)"
    },
    {
      "key": "A2.1.4",
      "name": "2.1.4 Training on mangrove conservation (protection, restoration, and management)",
      "code": "A2.1.4",
      "outcome": "2",
      "activityTitle": "Activity 2.1.4. Training on mangrove conservation (protection, restoration, & management)"
    },
    {
      "key": "A2.2.2",
      "name": "2.2.2 Financial literacy and management training for women fishers farmers",
      "code": "A2.2.2",
      "outcome": "2",
      "activityTitle": "Activity 2.2.2. Financial literacy and management training for women fishers farmers"
    },
    {
      "key": "A2.3.1",
      "name": "2.3.1 Market analysis and value chain analysis of priority fishery value chains",
      "code": "A2.3.1",
      "outcome": "2",
      "activityTitle": "Activity 2.3.1. Market analysis / value chain analysis of priority fishery value chains"
    },
    {
      "key": "A2.3.2",
      "name": "2.3.2 Organise training on market linkages and inclusive market access for women fishers",
      "code": "A2.3.2",
      "outcome": "2",
      "activityTitle": "Activity 2.3.2. Organise training on market linkages and inclusive market access for women fishers"
    },
    {
      "key": "A3.1.1",
      "name": "3.1.1 Mapping of CSOs and stakeholders working with women seaweed farmers (dibantu YKDA)",
      "code": "A3.1.1",
      "outcome": "3",
      "note": "Nama berdasarkan panduan folder; logframe mendefinisikan A3.1.1 sebagai asesmen kapasitas organisasi SPIDER.",
      "activityTitle": "Activity 3.1.1. Mapping of CSOs and stakeholders working with women seaweed farmers (dibantu YKDA)"
    },
    {
      "key": "fstp",
      "name": "FSTP (Financial Support to Third Parties)",
      "code": "A2.2.6",
      "outcome": "3",
      "note": "Penempatan folder Outcome 3 sesuai panduan DOCX; kode resmi logframe adalah A2.2.6 (Outcome 2).",
      "activityTitle": "FSTP (Financial Support to Third Parties)"
    },
    {
      "key": "A3.2.2",
      "name": "3.2.2 Support CSOs and community members to develop and implement a lobbying agenda for financing environment-friendly and community-led enterprises",
      "code": "A3.2.2",
      "outcome": "3",
      "activityTitle": "Activity 3.2.2. Support CSOs and community members with the development and implementation of an agenda for lobbying and negotiating financing opportunities for environment-friendly and community-led enterprises (e.g. policy / position paper, local ordinances / resolutions, campaigns)"
    }
  ]
};
function yearTwoActivity(year,entry){
 return String(year)==='2'?WAVES_YEAR_TWO.entries.find(e=>e.key===entry.key&&e.code===entry.code&&e.outcome===String(entry.outcome)):undefined;
}
function yearTwoObjective(year,outcome){
 return String(year)==='2'?WAVES_YEAR_TWO.objectives[String(outcome)]:undefined;
}
if(typeof module!=='undefined')module.exports={WAVES_YEAR_TWO,yearTwoActivity,yearTwoObjective};
