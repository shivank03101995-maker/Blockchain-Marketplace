const stateCitySeeds = {
  "Andhra Pradesh": ["Visakhapatnam", "Vijayawada", "Guntur", "Nellore", "Kurnool"],
  "Arunachal Pradesh": ["Itanagar", "Tawang", "Pasighat", "Ziro"],
  Assam: ["Guwahati", "Silchar", "Dibrugarh", "Jorhat", "Tezpur"],
  Bihar: ["Patna", "Gaya", "Muzaffarpur", "Bhagalpur", "Darbhanga"],
  Chhattisgarh: ["Raipur", "Bilaspur", "Durg", "Korba", "Jagdalpur"],
  Goa: ["Panaji", "Margao", "Mapusa", "Vasco da Gama"],
  Gujarat: ["Ahmedabad", "Surat", "Vadodara", "Rajkot", "Bhavnagar"],
  Haryana: ["Gurugram", "Faridabad", "Panipat", "Hisar", "Ambala"],
  "Himachal Pradesh": ["Shimla", "Dharamshala", "Mandi", "Solan", "Hamirpur"],
  Jharkhand: ["Ranchi", "Jamshedpur", "Dhanbad", "Bokaro", "Deoghar"],
  Karnataka: ["Bengaluru", "Mysuru", "Hubballi", "Mangaluru", "Belagavi"],
  Kerala: ["Thiruvananthapuram", "Kochi", "Kozhikode", "Thrissur", "Kollam"],
  "Madhya Pradesh": ["Bhopal", "Indore", "Jabalpur", "Gwalior", "Ujjain"],
  Maharashtra: ["Mumbai", "Pune", "Nagpur", "Nashik", "Aurangabad"],
  Manipur: ["Imphal", "Churachandpur", "Thoubal", "Bishnupur"],
  Meghalaya: ["Shillong", "Tura", "Jowai", "Nongpoh"],
  Mizoram: ["Aizawl", "Lunglei", "Champhai", "Serchhip"],
  Nagaland: ["Kohima", "Dimapur", "Mokokchung", "Tuensang"],
  Odisha: ["Bhubaneswar", "Cuttack", "Rourkela", "Sambalpur", "Puri"],
  Punjab: ["Ludhiana", "Amritsar", "Jalandhar", "Patiala", "Bathinda"],
  Rajasthan: ["Jaipur", "Jodhpur", "Udaipur", "Kota", "Ajmer"],
  Sikkim: ["Gangtok", "Namchi", "Gyalshing", "Mangan"],
  "Tamil Nadu": ["Chennai", "Coimbatore", "Madurai", "Tiruchirappalli", "Salem"],
  Telangana: ["Hyderabad", "Warangal", "Karimnagar", "Nizamabad", "Khammam"],
  Tripura: ["Agartala", "Udaipur", "Dharmanagar", "Kailasahar"],
  "Uttar Pradesh": ["Lucknow", "Kanpur", "Varanasi", "Prayagraj", "Agra", "Meerut", "Noida"],
  Uttarakhand: ["Dehradun", "Haldwani", "Haridwar", "Roorkee", "Rudrapur"],
  "West Bengal": ["Kolkata", "Siliguri", "Durgapur", "Howrah", "Asansol"],
  "Andaman and Nicobar Islands": ["Port Blair", "Diglipur", "Mayabunder"],
  Chandigarh: ["Chandigarh", "Manimajra", "Burail"],
  "Dadra and Nagar Haveli and Daman and Diu": ["Daman", "Diu", "Silvassa"],
  Delhi: ["New Delhi", "Dwarka", "Rohini", "Shahdara", "Saket"],
  "Jammu and Kashmir": ["Srinagar", "Jammu", "Anantnag", "Baramulla"],
  Ladakh: ["Leh", "Kargil", "Nubra", "Zanskar"],
  Lakshadweep: ["Kavaratti", "Andrott", "Minicoy"],
  Puducherry: ["Puducherry", "Karaikal", "Mahe", "Yanam"]
};

const tehsilPresets = {
  default: ["Central", "North", "South", "Rural"],
  metro: ["Central", "East", "West", "South"]
};

const villagePresets = {
  default: ["Ward 1", "Ward 2", "Village East", "Village West"],
  metro: ["Ward 11", "Ward 18", "Sector A", "Sector B"]
};

function getTehsilNames(city) {
  const preset = /Mumbai|Delhi|Bengaluru|Chennai|Hyderabad|Kolkata|Pune|Ahmedabad/.test(city)
    ? tehsilPresets.metro
    : tehsilPresets.default;

  return preset.map((label) => `${city} ${label}`);
}

function getVillageNames(city, tehsil) {
  const preset = /Central|East|West|South/.test(tehsil) ? villagePresets.metro : villagePresets.default;
  return preset.map((label) => `${city} ${label}`);
}

function buildHierarchy(seedMap) {
  return Object.fromEntries(
    Object.entries(seedMap).map(([state, cities]) => [
      state,
      Object.fromEntries(
        cities.map((city) => [
          city,
          Object.fromEntries(
            getTehsilNames(city).map((tehsil) => [tehsil, getVillageNames(city, tehsil)])
          )
        ])
      )
    ])
  );
}

export const locationHierarchy = buildHierarchy(stateCitySeeds);
export const stateOptions = ["Select State", ...Object.keys(locationHierarchy)];
