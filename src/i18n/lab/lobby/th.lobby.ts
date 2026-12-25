import type { LobbyKey } from './en.lobby';

export const WORDS: Record<LobbyKey, string> = {
  // G09: the departments' names, all of them here so that the lobby fetches one table
  archive: 'ห้องข้อมูล',
  box: 'กล่องทดสอบ',
  mods: 'โรงแต่ง',
  research: 'ฝ่ายวิจัย',
  sponsor: 'สปอนเซอร์',
  licence: 'ใบอนุญาต',
  gear: 'คลังอุปกรณ์',
  rally: 'แรลลี',
  crew: 'ทีมงาน',
  trophy: 'ห้องถ้วย',
  market: 'ตลาดนัด',
  train: 'สนามฝึก',
  tower: 'หอชน',
  league: 'ลีก',
  hunt: 'ค่าหัว',
  depts: 'แผนก',
  enter: 'เข้าไป',
  opened: 'ใหม่ในแล็บ:',
  // §3.3.210
  tour: 'เริ่มที่นี่: {dept}',
  spend: 'ใช้เงินตรงนี้ก่อน:',
  // S217
  nextDoor: 'ประตูถัดไป: สนามที่ {n}',
  // P12
  powBare: 'พื้นฐานที่ทุกคนมี',
  powWhy: 'พลังโจมตีกับพลังป้องกันช่วยเสริมกัน แต่ละบรรทัดคือส่วนที่เพิ่มให้โดยเฉลี่ย รวมกันแล้วเท่ากับพลังของคุณพอดี',
};
