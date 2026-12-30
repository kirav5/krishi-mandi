// A working subset of states, districts and their main mandi towns for the demo.
// Not the full list of India's districts.
export const LOCATIONS = [
  { state: 'Uttar Pradesh', hi: 'उत्तर प्रदेश', districts: [
    ['Lucknow', 'लखनऊ'], ['Kanpur Nagar', 'कानपुर नगर'], ['Agra', 'आगरा'], ['Bareilly', 'बरेली'], ['Hardoi', 'हरदोई'], ['Meerut', 'मेरठ'], ['Gorakhpur', 'गोरखपुर'] ] },
  { state: 'Madhya Pradesh', hi: 'मध्य प्रदेश', districts: [
    ['Indore', 'इंदौर'], ['Ujjain', 'उज्जैन'], ['Sehore', 'सीहोर'], ['Vidisha', 'विदिशा'], ['Dewas', 'देवास'], ['Hoshangabad', 'होशंगाबाद'] ] },
  { state: 'Punjab', hi: 'पंजाब', districts: [
    ['Ludhiana', 'लुधियाना'], ['Sangrur', 'संगरूर'], ['Bathinda', 'बठिंडा'], ['Patiala', 'पटियाला'], ['Moga', 'मोगा'] ] },
  { state: 'Haryana', hi: 'हरियाणा', districts: [
    ['Karnal', 'करनाल'], ['Hisar', 'हिसार'], ['Sirsa', 'सिरसा'], ['Kurukshetra', 'कुरुक्षेत्र'], ['Rohtak', 'रोहतक'] ] },
  { state: 'Rajasthan', hi: 'राजस्थान', districts: [
    ['Kota', 'कोटा'], ['Alwar', 'अलवर'], ['Bharatpur', 'भरतपुर'], ['Sri Ganganagar', 'श्री गंगानगर'], ['Jaipur', 'जयपुर'] ] },
  { state: 'Maharashtra', hi: 'महाराष्ट्र', districts: [
    ['Nashik', 'नाशिक'], ['Latur', 'लातूर'], ['Akola', 'अकोला'], ['Kolhapur', 'कोल्हापुर'], ['Nagpur', 'नागपुर'] ] },
  { state: 'Gujarat', hi: 'गुजरात', districts: [
    ['Rajkot', 'राजकोट'], ['Junagadh', 'जूनागढ़'], ['Banaskantha', 'बनासकांठा'], ['Mehsana', 'मेहसाणा'] ] },
  { state: 'Bihar', hi: 'बिहार', districts: [
    ['Patna', 'पटना'], ['Purnia', 'पूर्णिया'], ['Samastipur', 'समस्तीपुर'], ['Begusarai', 'बेगूसराय'] ] },
  { state: 'Karnataka', hi: 'कर्नाटक', districts: [
    ['Davanagere', 'दावणगेरे'], ['Belagavi', 'बेलगावी'], ['Raichur', 'रायचूर'], ['Mandya', 'मंड्या'] ] },
  { state: 'Telangana', hi: 'तेलंगाना', districts: [
    ['Nizamabad', 'निज़ामाबाद'], ['Warangal', 'वारंगल'], ['Khammam', 'खम्मम'], ['Karimnagar', 'करीमनगर'] ] },
];

export function validPlace(state, district) {
  const s = LOCATIONS.find((l) => l.state === state);
  return !!s && s.districts.some(([d]) => d === district);
}
