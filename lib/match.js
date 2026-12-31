// Decides what a question is asking, and which answer from the profile fits. Pure logic: it never touches the page.
globalThis.__jffMatch ??= (() => {
  const norm = (s = "") => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[’‘`]/g, "'").replace(/[*✱]/g, " ")
    .replace(/\((required|optional|facultatif|obligatoire)\)/g, " ").replace(/[\s\u00a0]+/g, " ").trim().replace(/[\s:]+$/, "");

  // Never filled and never remembered.
  const SECRET = /password|mot de passe|passcode|\bs\.?i\.?n\.?\b(?! (the|a|an)\b)|social (security|insurance)|\bssn\b|passport|date of birth|birth ?date|\bdob\b|date de naissance|credit card|card number|\bcvv\b|bank account|routing number|permit number|driver'?s licen[sc]e (number|no)|verification code|captcha|numero d'assurance/;
  // Promises, consents and signatures are the applicant's to make.
  const PROMISE = /\bi (hereby |have read|agree|certify|acknowledge|consent|confirm|understand|accept|attest|declare)|by (checking|clicking|submitting|signing|selecting)|terms (and|&|of)|privacy (policy|notice|statement)|\bconsent\b|\b(?:e[- ]?)?signature\b|\bsign(ed)? (here|your|below)|j'accepte|je (certifie|confirme|consens|declare)|certify that|collects?, uses?|acknowledge(ment)?\b/;
  // With your switch on, only wording recognised here is ticked: the site's terms, its privacy notice, or that what you wrote is true.
  const YES = /\b(agree|accept|acknowledge|consent|certify|confirm|attest|declare|understand|understood)\b|have (read|reviewed)|\bby (checking|clicking|submitting|selecting)|j'accepte|j'ai lu|je (certifie|confirme|consens|declare|reconnais)/;
  const TERMS = /\bterms (and|&) conditions|\bterms of (use|service)|(privacy|data protection) (policy|notice|statement)|\b(policy|notice|statement) (on|of|about) (data )?privacy|(collection|processing|use|storage|collect|process|store|use)\b.{0,60}\b(my|your) (personal )?(information|data)\b|\b(information|answers?|statements?|details|application|responses?|everything)\b.{0,90}\b(is|are) (all )?(true|accurate|correct|complete)\b|(read|reviewed|acknowledge|received)\b.{0,60}\b(notice|policy|policies|disclaimer|guidelines|terms)\b|(modalites|conditions) d'utilisation|termes et conditions|(politique|avis|declaration) (de|sur la) (confidentialite|protection)|renseignements.{0,60}(exacts|veridiques|vrais)/;
  // More than that: a signature, a legal right given up, marketing, or a fact about you. Always left to the person, even next to the words above.
  const MORE = /signature|\bsign(ed|ing)?\b|initials|(type|enter) your|background|criminal|\bcredit\b|\bdrugs?\b|medical|health|vaccin|disab|veteran|reference|investigat|(former|previous|past|current|other) employ|arbitrat|waive|\bdisputes?\b|class action|liabilit|indemnif|non-?(compete|solicit|disclosure)|confidentiality agreement|newsletter|marketing|promotion|\bupdates\b|\b(text|sms|whatsapp)\b|call me|talent (community|network|pool)|\b(future|other|similar) (\w+ )?(jobs?|opportunit\w+|openings?|positions?|roles?)|alerts?\b|keep (me|my)|\bretain|third part|partners|affiliates|(?<!')\bai\b|artificial|automated|biometric|recorded|recording|\bfees?\b|\bpay(ment)?\b|deduct|relocat|citizen|permanent resident|legally|authori[sz]ed? to|eligib|\bvisa\b|permit|sponsor|years?\b|experience|enrol|student|\bdegree|graduat|available|commut|on-?site|relative|conflict of interest|\bopt(ing)?[- ]?(in|out)\b|\b(do|does|did) not\b|\bdon't\b|not (agree|consent|accept|wish)|infolettre|verification des antecedents/;
  const BARE = /^(yes,? )?(i |j')?(have read (and )?)?((agree|accept|accepte|acknowledge|consent|confirm|certify|understand|understood)( and |, )?)+( (to|with))?( (the|this))?( (above|statement|following|information))?[.!]?$/;
  function agreeable(label, around = "") {
    let q = norm(label);
    if (!q || SECRET.test(q)) return false;
    if (BARE.test(q)) { q = `${q} ${norm(around)}`; if (!norm(around)) return false; } // "I agree" says nothing by itself: read what stands above it
    return YES.test(q) && TERMS.test(q) && !MORE.test(q);
  }
  const COMPANY_SPECIFIC = /\bwhy\b|pourquoi|what (interests|excites|attracts|draws|motivates)|interested in (this|working|joining|our)|cover letter|this (role|position|job|company|team)|our (company|team|mission|product)|join(ing)? (us|our|the team)/;

  // "Are you enrolled in a co-op program?/Êtes-vous inscrit...": the French half says the same thing again.
  const AGAIN = /^(.{10,}?)\s*\/\s*(avez|combien|quel(le)?s?|etes|veuillez|pouvez|parlez|disposez|acceptez|consentez|souhaitez|seriez|serez|comment|pourquoi|indiquez|est-ce|detenez|possedez|autorisez|niveau|annee|moyenne|programme|lieu|votre|si vous)\b.*$/;
  const once = (q) => q.replace(AGAIN, "$1");

  // "1. a. Are you ...": the number in front isn't part of the question.
  const unnumbered = (q) => q.replace(/^\(?\d{1,2}[.)]\s+(?=\S)/, "").replace(/^\(?[a-z][.)]\s+(?=\S)/, "");

  // Rules for full questions, checked first. Order matters.
  const QUESTIONS = [
    ["authTwoYears", /(authori[sz]ed|eligible|entitled|allowed|permitted) to work in canada\b.{0,40}\b(two|2) years\b/],
    ["conflict", /^(do|are|is|have) (you|any)\b.*\bconflicts? of interest\b/],
    ["gpaPercent", /^(?!(do|does|did|is|are|have|has) ).*((gpa|grade point|\baverage\b).*(percent|%)|(percent|%).*(gpa|grade point|\baverage\b))/],
    ["coopTerms", /(how many|number of) .{0,25}(co-?op|internship|work)[a-z/ -]{0,25}(terms?|placements?|internships?|co-?ops?)\b(?!.{0,40}(month|week|available|looking|seeking|remain|require))/],
    ["events", /^(have|did) you .{0,20}(attend|participat).*(event|webinar|info(rmation)? session|career fair|hackathon)/],
    ["authNoSponsor", /(authori[sz]ed|eligible|entitled|right to work|legally|able to work).*without.*(sponsor|visa)/],
    ["workStatus", /^(what|which|please (select|indicate|specify)|select|indicate).*(work (authori[sz]ation|permit|status)|immigration|citizenship|visa|legal) ?(status|type)?/],
    ["sponsor", /(require|need|requiring|needing|request).*(sponsor|\bvisa\b)|sponsorship (now|required|needed)|besoin d.*(parrainage|visa)/],
    ["auth", /(authori[sz]ed|eligible|entitled|permitted|legal(ly)? (right|able|allowed)|have the right|right) to (legally )?work|work authori[sz]ation|autorise.* a travailler|legalement.*travailler/],
    ["officialReferral", /(referr|recommend|introduc|relationship (with|to)).*(government|public|foreign) official/],
    ["official", /(family|relatives?|household|close associate|spouse).*(government (official|employee)|public official|politically exposed)|^(are|is|were|was) (you|any).*((government|public|foreign) official|politically exposed)|politically exposed/],
    ["auditor", /\b(pwc|pricewaterhouse ?coopers)\b/],
    ["registered", /(registered|registration|licen[sc]ed).*(\bciro\b|\biiroc\b|\bmfda\b|\bfinra\b|securities (commission|regulator|industry)|(financial|regulatory) (regulator|authority|body)|regulatory organi[sz]ation)/],
    ["keepOnFile", /keep (my|your) (application|profile|resume|information|details).{0,40}\b(file|record)|(application|profile|resume|details).{0,30}(kept )?on file|(considered|contacted?) (for|about) (other|future|similar)/],
    ["commLanguage", /^(?!.*(programming|coding)).*(language.{0,40}(communicat|correspond)|(communicat|correspond)\w* language|preferred language|language (of )?preference)|langue de (communication|correspondance)/],
    ["commute", /(within|a) (a )?(reasonable )?commut|commut(able|ing) distance|distance .{0,30}commut/],
    ["government", /(work(ed|ing)?|employ(ed|ee)).*(government (entity|agency|official|employee|department)|public official)|politically exposed/],
    ["accountingFirm", /work(ed)? (for|at|with|in) (a |an |any )?(public )?accounting firm/],
    ["designation", /^(do|are) you .*(professional|accounting) (designation|certification)/],
    ["prevEmployed", /(previously|ever|before|formerly|in the past).*(worked|employed|an employee|a contractor|intern(ed)?)\b.*\b(for|at|by|with|of|here)\b|(worked|been employed)\b.*\b(for|at|by|here)\b.*(before|previously|in the past)|former employee|deja travaille|^have you (ever )?worked (for|at|with) [^?]{2,40}\??$/],
    ["over18", /(at least|over|above|older than) (18|eighteen)|(18|eighteen) (years|or older)( of age| old)?|legal working age|age de 18/],
    ["prefLocations", /^(?!(is|are|do|does|would|can|will) ).*((preferred|top|desired) .{0,25}(locations?|offices?|cities)\b|(locations?|offices?|cities)\b.*(order of )?preference)/],
    ["relocate", /willing(ness)? to relocat|able to relocat|open to relocat|consider relocat|pret.* demenager/],
    ["hear", /how did you (first )?(hear|learn|find|come across|discover|get to know|become aware)|(where|how) did you .{0,20}(hear|learn|find|see|get|discover|come across).{0,40}(us|job|role|position|opportunity|opening|posting|vacancy|company|information|info)\b|how (were|are) you (referred|introduced|made aware)|heard about (us|this)|comment avez-vous (entendu|connu|decouvert)|(referral|application|candidate|recruitment) source|source of (application|referral|information)|^source$/],
    ["nonCompete", /non-?compet|non-?solicit|restrictive covenant/],
    ["relatives", /(relatives?|family members?|friends?|related to|personal relationship).*(work|employ|at (this|our) company)/],
    ["backgroundCheck", /(willing|agree|able|comfortable|open|pass|undergo|complete).*(background|criminal|reference|credit|drug).{0,20}(check|screen|test|verification)/],
    ["gradYear", /^(?!.*month).*(graduat.*\byear\b|\byear\b.*graduat)/], ["gradMonth", /^(?!.*year).*(graduat.*\bmonth\b|\bmonth\b.*graduat)/],
    ["employed", /are you (currently|presently) (employed|working)\??$/],
    ["offers", /(offer deadlines?|competing offers?|other offers|in process with other companies|interviewing with other)/],
    ["sms", /\b(sms|whatsapp|text messag(e|es|ing))\b/],
    ["weekends", /(available|able|willing).*(evening|weekend)/],
    ["internBefore", /(previously |ever )?(completed|had|done) (at least )?(1|one|an?|any)( or more)? (previous |prior )?(internship|co-?op)/],
    ["finalTerm", /(final|last) (co-?op|work|internship|academic)( work)?[ -]?(term|placement|semester)/],
    ["termPreferred", /prefer.*(co-?op|work[- ]term|internship|placement|term).*(length|duration|months)|preferred (length|duration)/],
    ["termLengths", /(length|duration)s?\b.*(co-?op|work[- ]term|internship|placement)|(co-?op|work[- ]term|internship|placement)s?\b.{0,30}(length|duration)/],
    ["season", /(which|what) (internship |work |co-?op |academic )?(season|term|semester)/],
    ["timezone", /time ?zone/],
    ["yearOfStudy", /year of (your )?(study|studies|program|school|university|college)|(what|which) year (are you|of)|current (academic|school) (year|standing)|class standing|annee d'etudes/],
    ["backToSchool", /\benrol?led as an? .{0,30}student\b.*\breturn(ing)? to (school|(my |your )?studies|university|college)\b.*\bafter\b/],
    ["returning", /return(ing)? to (your |full.?time )?(school|studies|university|college|program|study)|will you (still )?be (enrol|registered|a student)|(remaining|semester|term) .*(after|following) (the|this|your) (internship|co-?op)/],
    ["coop", /(enrol?led|registered|participat|part of|student).*\bco-?op\b|co-?op (program|student|credit)|(academic|course|school) credit|internship (program )?through your (school|university|college)/],
    ["student", /^(?!.*graduation).*(are you (currently |presently )?(a |an )?(current(ly)? )?(full[- ]time |part[- ]time |post-secondary |university |college |undergraduate )*student|(currently|presently|actively) (enrol|registered|attending|pursuing|studying)|enrol?led (in|at) (a|an|any) .*(school|university|college|program|institution|degree))/],
    ["schoolCountry", /country.{0,40}(school|university|college|institution|studies|study(ing)?)\b|(school|university|college|institution).{0,25}\bcountry/],
    ["faculty", /\bfaculty\b/],
    ["gradRequired", /(work term|co-?op|internship|placement).*(required|requirement|mandatory).*(graduat|degree|program|diploma)|(require|mandatory).*(work term|co-?op|internship|placement).*(graduat|degree)/],
    ["rankMatch", /\brank(ing)?\b.*\bmatch(ing)?\b|\bmatch(ing)?\b.*\brank(ing)?\b|(rank|match)(ing)? process/],
    ["advisorEmail", /(co-?op|career|academic|internship|placement|school).{0,20}(advis[eo]r|coordinator|officer|contact).*e-?mail/],
    ["advisorName", /(co-?op|career|academic|internship|placement).{0,20}(advis[eo]r|coordinator|officer)/],
    ["termLength", /^(?!when).*(available|able|commit|availability|open).*\b(\d{1,2}|three|four|five|six|eight|twelve|sixteen)[- ]?(to[- ]\d+ |-\d+ )?months?\b|how (many months|long).*(available|availability|intern|co-?op|work term)/],
    ["fullTime", /(available|able|commit|willing).*(full[- ]time|40 hours|37\.5 hours|35 hours)|\brequires full[- ]time (availability|hours)\b[^.?]*\. are you able to meet this requirement\?/],
    ["minEducation", /^do you (meet|have|possess|satisfy) (all )?(of )?the minimum (education|academic)\w* (requirement|qualification)s?( (for|of) (the|this) (position|role|job))?\??$/],
    ["minLanguage", /^do you (meet|have|possess|satisfy) (all )?(of )?the minimum language (requirement|qualification)s?( (for|of) (the|this) (position|role|job))?\??$/],
    ["understandHours", /^do you understand the (time commitment|work(ing)? (arrangements?|hours|schedule))( ?\([^)]*\))?( requirements?)?( (for|of) (the|this) (position|role|job))?\??$/],
    ["otherWork", /^are you (currently |presently )?(involved|engaged) in (any )?other (employment|business|work)\b/],
    ["onsite", /(able|willing|available|comfortable|open|ok(ay)?|commit|can|agree|work|come).*(on-?site|(in|into|from|at) (the |our |an? |their |designated )?([a-z]+ )?office|in[- ]person|in[- ]office|hybrid|commut|days (a|per|each) week)/],
    ["travel", /(willing|able|open|comfortable|available).*\btravel/],
    ["driver", /driver'?s? licen[sc]e|(own|access to|reliable) (a )?(vehicle|car|transportation)/],
    ["french", /french.*(fluen|proficien|level|speak|skill|bilingual|language|compet|comfortable)|(fluen|proficien|level|speak|bilingual|compet|comfortable).*french|niveau de francais|parlez-vous francais/],
    ["english", /english.*(fluen|proficien|level|speak|skill|language|compet)|(fluen|proficien|level|speak|compet).*english/],
    ["salary", /(salary|compensation|pay|wage|remuneration)( range)? (expectation|requirement|expected)|(expected|desired|minimum|target).*(salary|compensation|pay\b|wage|hourly)|attentes salariales|salaire (souhaite|attendu)/],
    ["startDate", /(earliest|available|availability|when (can|could|would) you|desired|preferred|possible).*start|start(ing)? date.*(available|availability)|date (de debut|de disponibilite)|available to (start|begin)|when are you available|date available/],
    ["gradDate", /(expected|anticipated|estimated)?.*graduat(ion|e|ing).*(date|year|month|when)|when (do|will|are) you.*(graduat|finish|complet)|(date|year) of graduation|^(expected |anticipated )?graduation$|when.*(complete|finish).*(studies|degree|program)|date of (degree completion|graduation)|(what|quelle) (year|annee).*(finish|graduate|complete|termine)|date d'obtention/],
    ["disability", /disabilit|handicap/],
    ["veteran", /veteran|protected status|military (status|service)/],
    ["hispanic", /hispanic|latin[oax]/],
    ["race", /\brace\b|ethnicit|visible minorit|racial/],
    ["indigenous", /\bidentif(y|ication)( yourself)?( as)?( being)?( an?)? (indigenous|aboriginal)\b|\bare you (an? )?(indigenous|aboriginal)( person)?\??$|^(indigenous|aboriginal)( (status|identity|self-identification))?$/],
    ["orientation", /sexual orientation|lgbt|transgender/],
    ["pronouns", /pronoun|pronoms/],
    ["gender", /\bgender\b|^sex$|^genre$|\bidentify as\b.*(man|woman)/],
  ];
  // Rules for short field names such as "First Name". Only used when the label is short, so a long question that mentions "email" isn't mistaken for one.
  const FIELDS = [
    ["wantPlace", /^(desired |expected |preferred )?job location$/],
    ["jobCategory", /^(job |career |desired )?(category|industry|function)$|^(desired|preferred) (field|category|industry)$/],
    ["resumeLanguage", /^(resume |cv )?language$/],
    ["yearsExperience", /^(total )?(number of )?(years? of (work |professional |working )?experience|experience years?)$/],
    ["jobLevel", /^(expected|desired|preferred|target)( job| career| position)? level$|^expected (position|seniority)$/],
    ["qualification", /^qualification(\(s\)|s)?$/],
    ["startEnd", /^start ?(date)? ?(\/|-|–|to|and|&) ?end( dates?)?$/],
    ["skills", /^(type to add |add |your |key |technical )?skills?( \(.*\))?$|^competences$/],
    ["preferredName", /preferred( first)? name|nickname|goes by|known as|nom usuel|prenom usuel/],
    ["skip", /middle|pronunciation|phonetic|suffix|maiden|extension|\bext\b|fax|emergency|referr|reference|manager|supervisor|recruiter|twitter|^x (url|profile)|facebook|instagram|confirm your phone/],
    ["firstName", /^(given|first) names?(?: as on (?:your )?id)?$|\b(first|given|legal first) name\b|^prenom|^firstname$|^fname$/],
    ["lastName", /^(family|last) names?$|\b(last|family|sur) ?name\b|^surname|nom de famille|^lastname$|^lname$/],
    ["fullName", /^(your |full |legal |candidate |applicant )*name( \(.*\))?$|^full legal name|^nom( complet)?$|^nom et prenom|first and last name/],
    ["phoneCountry", /(country|phone) ?(phone )?code|phone.*country|indicatif/],
    ["phoneType", /phone (device )?type|device type/],
    ["email", /e-?mail|courriel/],
    ["phone", /phone|mobile|telephone|cell/],
    ["linkedin", /linked ?in/],
    ["github", /git ?hub/],
    ["website", /^personal url$|website|portfolio|personal (site|page)|site web|other url/],
    ["jobTitle", /^(job|position|role|your) title|^title$|^titre( du poste)?$|^position( held)?$/],
    ["currentTitle", /(current|most recent|present) (job |position |role )?(title|role|position)|poste actuel/],
    ["currentCompany", /(current|most recent|present) (company|employer|organi[sz]ation)|entreprise actuelle|employeur actuel|^org$/],
    ["company", /^(company|employer|organi[sz]ation)( name)?$|name of employer|^entreprise$|^employeur$/],
    ["jobDescription", /^(role |job )?(description|responsibilities|duties)$|description of (duties|role)/],
    ["currentJob", /i (currently|still) work (here|in this role)|current(ly)? (work(ing)? here|employed here|position|role)$|^current$/],
    ["school", /^(?:current |most recent )?(?:school|university|college|institution) (?:attended|attending|of study)$|^(name of )?(the |your )?(school|university|college|(academic |educational |post-secondary )?institution)( ?(\/|,|or) ?(school|university|college|institution))*( name)?$|name of (the |your )?(school|university|institution)|(college|university|school) (you|name|attend|do\/did|did|do)|^college ?\/ ?university$|^(etablissement|ecole|universite)$/],
    ["degree", /^degree|degree (type|level)|(highest )?level of education|highest (degree|education)|(degree|education).*(pursuing|working toward|enrol|completing|obtain)|pursuing.*degree|(education|study) level|level of study|^diplome|niveau d'etudes/],
    ["field", /^(?:primary |college |university )?major(?: subject)?$|^course of study$|field (or area )?of study|academic program$|^(major|discipline|program|area of study|specialization)\b|domaine d'etudes|programme d'etudes/],
    ["gpa", /\bc?gpa\b|grade point|overall result/],
    ["startMonth", /start( date)?[ -]month|from month/], ["startYear", /start( date)?[ -]year|from year/],
    ["endMonth", /end( date)?[ -]month|to month/], ["endYear", /(end( date)?|graduation)[ -]year|to year/],
    ["start", /^(start date|from|date from|start|date de debut|debut)$/],
    ["end", /^(end date|to|date to|end|date de fin|fin|to \(actual or expected\)|graduation date)$/],
    ["postal", /postal|zip|postcode|code postal/],
    ["street", /^(street|home|mailing|current|full)? ?address( line)? ?1?$|street address|^adresse( postale)?$/],
    ["province", /^county ?\/ ?(state|province|region)$|^(state|province|region) ?\/ ?county$/],
    ["skip", /address( line)? ?[23]|apartment|suite|unit number|county/],
    ["city", /^(city|town|ville|city\/town)$/],
    ["location", /^(current |your |home )?(location|city)( \(city\)|,? ?(and|&|\/)? ?(state|province).*)?$|where are you (currently )?(located|based)|(location|city) \(city\)|candidate-location|location-input/],
    ["province", /^(?!.*\bcountry\b.{0,3}\bregion\b).*\b(state|province|territory|region)\b/],
    ["country", /^(country|pays)( of residence|\/region of residence|\/region| or region| de residence)?$|country (you|do you|are you).*(live|reside|located)|(which|what) (is your )?(current )?country|country of residence/],
    ["notice", /notice period/],
  ];
  const AUTOCOMPLETE = { "given-name": "firstName", "family-name": "lastName", name: "fullName", email: "email", tel: "phone", "tel-national": "phone", "street-address": "street", "address-line1": "street", "address-level2": "city", "address-level1": "province", "postal-code": "postal", country: "country", "country-name": "country", organization: "currentCompany", "organization-title": "currentTitle" };
  const EEO = ["disability", "veteran", "hispanic", "race", "indigenous", "orientation", "pronouns", "gender"];
  const FACTS = ["over18", "relocate", "nonCompete", "relatives", "government", "backgroundCheck", "returning", "coop", "student", "fullTime", "onsite", "travel", "driver", "employed", "offers", "sms", "weekends", "internBefore", "official", "officialReferral", "auditor", "registered", "keepOnFile", "commute", "gradRequired", "rankMatch", "finalTerm", "aiTools", "accountingFirm", "designation", "events", "minEducation", "minLanguage", "understandHours", "otherWork", "conflict"];
  // The same words with a detail that can change the answer: leave these to the person.
  const SPECIFIC = { student: /ph\.?d|doctora|master|graduate (degree|program|school)|completed|within|following|(program|degree) in\b|accredited/, fullTime: /\bfrom\b|following|\d{4}/, onsite: /interview|which|let us know|\bnear\b/,
    english: /other than|and (portuguese|spanish|mandarin|german|cantonese|japanese|french)|languages?\(s\)/, french: /other than/, gradYear: /high school|within|bachelor.* or /, travel: /restrict|impediment/, relocate: /currently based|within \d/, employed: /by|for/, offers: /explain|which compan/ };
  const YESNO = ["authTwoYears", "authNoSponsor", "sponsor", "auth", "prevEmployed", "backToSchool", ...FACTS];

  function countryIn(q) {
    const hits = [];
    if (/\bcanad(a|ian)\b/.test(q)) hits.push("canada");
    if (/\b(u\.s\.?a?\.?|usa?|united states|etats-unis)(?![a-z])/.test(q.replace(/\b(join|with|contact|tell|about|for|let|to|why|by|at|from|give) us\b/g, ""))) hits.push("usa");
    if (/\b(u\.?k|united kingdom|europe|e\.?u|india|australia|singapore|germany|france|ireland|netherlands|japan|mexico|brazil|israel|poland|spain|hong kong|china)\b/.test(q)) hits.push("other");
    return hits.length === 1 ? hits[0] : hits.length ? "several" : null;
  }

  // "Are you eligible to work in ...? (i.e. I am a citizen, a permanent resident, or hold a permit)": the question is the part before the
  // examples. Kept whole if the examples add a condition of their own.
  const plainAuth = (q) => {
    const m = q.match(/^((?:are you|do you have) [^?(]*\bto work\b[^?(]*\?) ?\(i\.?e\.?,? ([^)]*)\)?\W*$/);
    return m && !/\b(not|no|never|without|only|unless|except|unrestricted|sponsor\w*|any employer)\b|n't\b/.test(m[2]) ? m[1] : q;
  };

  function classify(label, hint = {}) {
    const q = plainAuth(once(unnumbered(norm(label)))), ids = norm([hint.name, hint.id].filter(Boolean).join(" ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_\-[\].]+/g, " "));
    if (SECRET.test(q) || hint.type === "password" || (!q && SECRET.test(ids))) return { key: "secret" };
    // "Do you consent to the use of AI-enabled tools?" after a long explanation: your own saved yes or no.
    if (/\?$/.test(q)) { const ask = q.split(/(?<=[.?!])\s+/).at(-1); if (/^do you (consent|agree) to .*(\bai\b|artificial intelligence)/.test(ask) && !/\bnot\b|n't\b|opt(ing)?[ -]?out/.test(ask)) return { key: "aiTools" }; }
    if (PROMISE.test(q) || /\be[- ]?signature\b/.test(ids)) return { key: "promise" };
    if (/^(please )?self[- ]?describe\b/.test(q)) return null; // only for people the list above it doesn't fit
    if (/^(if |si )/.test(q)) return null; // follow-ups like "If yes, please explain"
    if (/\b(?:authori[sz]|sponsor|eligib|right to work|visa|parrainage|autorise|permis de travail)/.test(q) &&
        (/\b(?:never|permanent(?:ly)?|indefinite(?:ly)?|unrestricted|sans|jamais|pas|aucun)\b/.test(q) ||
         /\b(?:and|or|et|ou)\s+(?:are|will|can|do|have|would|must|over|under|at least|require|need|able|currently|etes|avez|devrez)\b/.test(q) ||
         /\?.+\?/.test(q))) return null;
    const negated = /\bnot\b|n't\b|unable/.test(q.replace(/\bor not\b|whether or not/g, ""));
    // The examples after "i.e." can be long: the question is what stands before them.
    const core = q.split(/,? \(?i\.e\./)[0];
    for (const [key, re] of QUESTIONS) if (re.test(q)) {
      // "Can you work without needing sponsorship?" and other flipped questions would get the opposite answer, so leave them.
      if (YESNO.includes(key) && (negated || (key === "sponsor" && /without|\bno need/.test(q)))) return null;
      if (SPECIFIC[key]?.test(q) || (FACTS.includes(key) && (key === "official" && re.test(core) ? core : q).length > 260)) return null;
      if (FACTS.includes(key) && /^(why|which|what|when|where|who|how|describe|explain|list|tell|please (describe|explain|list|provide|share|tell)|i )\b/.test(q)) return null; // asks for words, not yes or no
      return { key, country: ["auth", "sponsor", "authNoSponsor", "workStatus"].includes(key) ? countryIn(q) : undefined };
    }
    const asks = /^(are|is|do|does|did|have|has|can|will|would|es-tu|etes-vous|avez-vous|as-tu) /.test(q); // a yes/no question, not a field name
    if (q && q.length <= 70 && !asks) for (const [key, re] of FIELDS) if (re.test(q)) return key === "skip" ? null : { key };
    if (AUTOCOMPLETE[hint.autocomplete]) return { key: AUTOCOMPLETE[hint.autocomplete] };
    if (!q || hint.weak) for (const [key, re] of FIELDS) if (ids.length < 60 && re.test(ids)) return key === "skip" ? null : { key };
    return null;
  }

  const MONTH = "January February March April May June July August September October November December".split(" ");
  const ym = (s) => { const [y, m] = (s || "").split("-"); return y ? { y, m: m ? +m : 0 } : null; };
  const longDate = (s) => { const d = ym(s); return d ? (d.m ? `${MONTH[d.m - 1]} ${d.y}` : d.y) : ""; };

  const yes = (v, why) => (v === "yes" ? { yesno: true } : v === "no" ? { yesno: false } : { why });

  // Returns {value} or {yesno} or {date}, or {why} when the person has to answer.
  function answer(hit, p, ctx = {}) {
    const b = p.basics || {}, a = p.answers || {}, { key } = hit, blank = "Not in your details yet";
    const text = (v, why = blank) => (v ? { value: String(v) } : { why });
    if (["auth", "sponsor", "authNoSponsor"].includes(hit.key)) {
      // "the country where this job is located": Job Radar knows where the job is.
      const country = hit.country || ctx.country;
      if (country === "several") return { why: "Asks about more than one country" };
      if (!country) return { why: "Doesn't say which country" };
      const w = (a.work || {})[country] || {}, none = "Work rights for this country aren't in your details";
      if (key === "auth") return { ...yes(w.authorized, none), any: w.authorized === "yes" && w.sponsor === "no" };
      if (key === "sponsor") return yes(w.sponsor, none);
      if (!w.authorized || !w.sponsor) return { why: none };
      return { yesno: w.authorized === "yes" && w.sponsor === "no" };
    }
    if (key === "authTwoYears") { // two facts: allowed to work now, and for the next two years
      const now = a.work?.canada?.authorized, on = a.authTwoYears;
      if (now === "no") return { yesno: false, stay: "none" };
      return now === "yes" && on ? { yesno: on === "yes", stay: on === "yes" ? "on" : "ends" } : { why: blank };
    }
    // Which of them it is about, only you can say.
    if (key === "conflict") return a.conflict === "no" ? { yesno: false } : { why: a.conflict === "yes" ? "You said there is one, so answer this yourself" : blank };
    if (key === "prevEmployed") {
      // It must be about this company: "Have you ever worked with Python?" is a different question.
      const who = norm(ctx.label).match(/\b(?:for|at|by|with|of)\s+(.+)/)?.[1] || "";
      const here = /^(us|our|this|the) ?(company|organi[sz]ation|firm|employer|team)?\b/.test(who) || /\bhere\b|former employee/.test(norm(ctx.label)) || /^[^?]{2,60}\bor (any|one) (of )?(its |our |their |the )?(subsidiar|affiliat)/.test(who) || (who.split(/[^\p{L}\d]+/u)[0].length > 2 && norm(ctx.title).split(/[^\p{L}\d]+/u).includes(who.split(/[^\p{L}\d]+/u)[0]));
      if (!here) return { why: "Not sure this is about this company" };
      const seen = norm(`${ctx.label} ${ctx.title}`), mine = [...(p.experience || []).map((e) => e.company), b.currentCompany].filter(Boolean);
      if (mine.some((c) => seen.includes(norm(c).split(" ")[0]))) return { why: "You may have worked here, so check this one" };
      return yes(a.prevEmployed, blank);
    }
    if (key === "termLength") {
      const max = parseInt(a.maxMonths, 10), WORDS = { three: 3, four: 4, five: 5, six: 6, eight: 8, twelve: 12, sixteen: 16 }, q = norm(ctx.label);
      if (!max) return { why: blank };
      if (/^how (many|long)/.test(q)) return { value: `${max} months`, months: max };
      const asked = [...q.matchAll(/\b(\d{1,2}|three|four|five|six|eight|twelve|sixteen)[- ]?(?=months?\b)/g)].map((m) => WORDS[m[1]] || +m[1]);
      return asked.length === 1 ? { yesno: asked[0] <= max } : { why: "Asks about more than one length" };
    }
    if (["onsite", "commute"].includes(key) && a[key] === "yes" && ctx.places?.length) {
      // Going to the office means being able to live near it.
      const home = [b.city, provinceName(b.province)].filter(Boolean).map(norm), code = Object.keys(PROV).find((k) => norm(PROV[k]) === norm(provinceName(b.province)));
      const near = ctx.places.some((x) => home.some((h) => norm(x).includes(h)) || (code && new RegExp(`,\\s*${code}\\b`).test(norm(x))));
      if (!near && a.relocate !== "yes") return { why: "This office is outside your area" };
    }
    // Only you know which events, so a yes stays yours to write.
    if (key === "events") return a.events === "no" ? { yesno: false } : { why: a.events === "yes" ? "Say which events yourself" : blank };
    // Two facts in one sentence: yes needs both.
    if (key === "backToSchool") return a.student === "no" || a.returning === "no" ? { yesno: false } : a.student === "yes" && a.returning === "yes" ? { yesno: true } : { why: blank };
    if (YESNO.includes(key)) return yes(a[key], blank);
    if (key === "coopTerms") { const n = a.coopTerms || (a.internBefore === "no" ? "0" : ""); return /^\d+$/.test(n) ? { value: n, count: +n } : { why: blank }; }
    // Never worked out from a 4-point GPA: every school converts differently.
    if (key === "gpaPercent") { const g = String(p.education?.[0]?.gpa || ""), v = a.gpaPercent || (/%/.test(g) || parseFloat(g) > 12 ? g : ""); return text(v.replace(/\s*%\s*$/, ""), "Your average as a percentage isn't in your details yet"); }
    // A list of offices: the one this job is in, else the first of your own cities that is on it.
    if (key === "prefLocations") { const mine = String(a.prefLocations || "").split(/[;\n]|,(?!\s*[A-Z]{2}\b)/).map((x) => x.trim()).filter(Boolean); return { ...text(a.prefLocations), ...(mine.length || ctx.places?.length || ctx.heading ? { cities: mine, places: ctx.places || [], heading: ctx.heading || "", why: undefined } : {}) }; }
    if (key === "hear") return text(a.hear || ctx.source, "Choose the real job source in My details");
    if (["yearOfStudy", "french", "english", "season", "timezone", "commLanguage", "schoolCountry", "faculty", "termLengths", "advisorName", "advisorEmail"].includes(key)) return text(a[key]);
    if (key === "termPreferred") { const m = parseInt(a.termPreferred, 10); return m ? { value: `${m} months`, months: m } : { why: blank }; }
    if (key === "skills") { const list = String(b.skills || "").split(/[,;\n]/).map((x) => x.trim()).filter(Boolean); return list.length ? { value: list.join(", "), list } : { why: blank }; }
    if (key === "gradYear" || key === "gradMonth") {
      const d = ym(p.education?.[0]?.end);
      if (!d || (key === "gradMonth" && !d.m)) return { why: blank };
      return { value: key === "gradYear" ? d.y : MONTH[d.m - 1], ...(key === "gradMonth" ? { month: +d.m } : {}) };
    }
    if (EEO.includes(key)) return a[key] ? { value: a[key], eeo: true } : { why: "Personal question, left for you", optional: true };
    if (["salary", "startDate", "notice", "workStatus"].includes(key)) return text(a[key]);
    const edu = (p.education || [])[ctx.n || 0], job = (p.experience || []).filter((e) => e.isJob)[ctx.n || 0];
    // A program that isn't on the form's list: the nearest ones you allow, in order. Only for lists; a box you type in gets the real name.
    if (key === "field" && edu?.field) return { value: String(edu.field), also: programs(edu) };
    // Resume boards ask for a whole profile. What is worked out rather than saved carries a note, so it gets a second look.
    if (key === "wantPlace") { const own = String(a.prefLocations || "").split(/[;\n]|,(?!\s*[A-Z]{2}\b)/).map((x) => x.trim()).filter(Boolean), tries = [...own, b.city, provinceName(b.province), b.country].filter(Boolean); return tries.length ? { value: tries[0], tries, note: "Where you'd like to work. Please check it" } : { why: blank }; }
    if (key === "jobCategory") {
      if (a.jobCategory) return { value: a.jobCategory, tries: String(a.jobCategory).split(/[,;\n]/).map((x) => x.trim()).filter(Boolean) };
      return /software|comput|information (tech|sys)/.test(norm(p.education?.[0]?.field)) ? { value: "Information Technology", tries: ["Information Technology", "Software", "Computer", "IT"], note: "Chosen from your field of study. Please check it" } : { why: blank };
    }
    if (key === "jobLevel") {
      if (a.jobLevel) return { value: a.jobLevel, tries: String(a.jobLevel).split(/[,;\n]/).map((x) => x.trim()).filter(Boolean) };
      return a.student === "yes" ? { value: "Internship", tries: ["Internship", "Intern", "Co-op", "Student", "Entry Level", "Entry", "Junior"], note: "Chosen because you're a student. Please check it" } : { why: blank };
    }
    if (key === "resumeLanguage") return a.commLanguage ? { value: a.commLanguage } : { value: "English", note: "Your resume is in English. Please check it" };
    if (key === "yearsExperience") {
      if (/^\d+(\.\d+)?$/.test(a.yearsExperience || "")) return { value: a.yearsExperience, years: +a.yearsExperience };
      const months = monthsWorked((p.experience || []).filter((e) => e.isJob), ctx.now || new Date());
      return months ? { value: months < 12 ? "Less than 1 year" : String(Math.floor(months / 12)), years: months / 12, note: `Worked out from your jobs' dates: ${months} month${months > 1 ? "s" : ""}. Please check it` } : { why: blank };
    }
    if (key === "qualification") return ctx.section !== "edu" ? { why: "Yours to describe" } : edu ? text([edu.degree, edu.field].filter(Boolean).join(", ")) : { why: "No more schools in your details", optional: true };
    if (key === "eduNote") { const d = ym(edu?.end), now = ctx.now || new Date(); return d?.m && (+d.y > now.getFullYear() || (+d.y === now.getFullYear() && d.m > now.getMonth() + 1)) ? { value: `Expected graduation: ${longDate(edu.end)}` } : { why: "Yours to write, if you want one", optional: true }; }
    if (key === "startEnd") {
      const from = ctx.section === "edu" ? edu : ctx.section === "job" ? job : null, short = (s) => longDate(s).replace(/^(\w{3})\w* /, "$1 ");
      if (!from) return { why: ctx.section ? "No more in your details" : blank, optional: true };
      const end = from.current ? "Present" : short(from.end);
      return from.start && end ? { value: `${short(from.start)} - ${end}` } : { why: "Your details need both dates for this" };
    }
    if (["school", "degree", "field", "gpa"].includes(key)) return edu ? text(edu[key]) : { why: "No more schools in your details", optional: true };
    if (key === "gradDate") return p.education?.[0]?.end ? { date: p.education[0].end, value: longDate(p.education[0].end), exact: a.gradExact || "" } : { why: blank };
    if (["jobTitle", "company", "jobDescription", "jobLocation"].includes(key)) return job ? text(job[{ jobTitle: "title", company: "company", jobDescription: "description", jobLocation: "location" }[key]]) : { why: "No more jobs in your details", optional: true };
    if (key === "currentJob") return job ? { yesno: !!job.current } : { why: blank, optional: true };
    const part = key.match(/^(start|end)(Month|Year)?$/);
    if (part) {
      const from = ctx.section === "edu" ? edu : ctx.section === "job" ? job : null;
      const d = from && ym(from[part[1]]);
      if (!d) return { why: from?.current && part[1] === "end" ? "You still work here" : blank, optional: !!from?.current };
      if (part[2] === "Year") return { value: d.y };
      if (part[2] === "Month") return d.m ? { value: MONTH[d.m - 1], month: +d.m } : { why: "Your details only have the year" };
      const day = key === "end" && ctx.section === "edu" && !ctx.n && a.gradExact?.startsWith(from.end) ? a.gradExact : undefined; // the exact day, if you saved it
      return { date: from[part[1]], value: longDate(from[part[1]]), exact: day };
    }
    if (key === "fullName") return text([b.firstName, b.lastName].filter(Boolean).join(" "));
    if (key === "location") return b.city ? { value: [b.city, provinceName(b.province), b.country].filter(Boolean).join(", "), city: b.city } : { why: blank };
    if (key === "city") return b.city ? { value: b.city, city: b.city } : { why: blank };
    if (key === "phoneCountry") return b.phone ? text(b.country) : { why: blank };
    if (key === "phoneType") return b.phone ? { value: "Mobile" } : { why: blank };
    if (key === "province") return text(provinceName(b.province));
    return text(b[key]);
  }

  // Months in paid jobs, counting two at the same time once. 0 when a date is missing, because then nobody can tell.
  function monthsWorked(jobs, now) {
    const seen = new Set(), today = now.getFullYear() * 12 + now.getMonth();
    for (const j of jobs) {
      const s = ym(j.start), e = j.current ? null : ym(j.end);
      if (!s?.m || (!j.current && !e?.m)) return 0;
      for (let m = s.y * 12 + s.m - 1, end = Math.min(today, e ? e.y * 12 + e.m - 1 : today); m <= end; m++) seen.add(m);
    }
    return seen.size;
  }
  // "Less than 1 year", "1-2 years", "3+ years", "5 years": the one that holds this many.
  function chooseYears(o, years) {
    const n = Math.floor(years), fits = o.flatMap((x, i) => {
      const d = (x.match(/\d+/g) || []).map(Number);
      if (!d.length) return years === 0 && /^(no\b|none|fresh)/.test(x) ? [i] : [];
      if (/\b(less|under|below|fewer)\b|^</.test(x)) return years < d[0] ? [i] : [];
      if (d.length > 1) return n >= d[0] && n <= d[1] ? [i] : [];
      return (/\+|\b(more|over|above)\b|^>/.test(x) ? n >= d[0] : n === d[0] && (n > 0 || years === 0)) ? [i] : [];
    });
    return fits.length ? fits.at(-1) : -1;
  }

  const PROV = { on: "Ontario", qc: "Quebec", bc: "British Columbia", ab: "Alberta", mb: "Manitoba", sk: "Saskatchewan", ns: "Nova Scotia", nb: "New Brunswick", nl: "Newfoundland and Labrador", pe: "Prince Edward Island", yt: "Yukon", nt: "Northwest Territories", nu: "Nunavut" };
  const provinceName = (s = "") => PROV[s.trim().toLowerCase()] || s;
  const aliases = (key, v) => {
    const n = norm(v), out = [n];
    if (/^(united states|usa?|u\.s\.a?\.?)/.test(n)) out.push("united states", "united states of america", "usa", "us");
    for (const [k, name] of Object.entries(PROV)) if (norm(name) === n) out.push(k);
    if (key === "degree") for (const [re, ...as] of [[/bachelor|\bb\.?(sc|eng|a|tech|com)/, "bachelor's degree", "bachelors degree", "bachelor's", "bachelors", "bachelor", "undergraduate"], [/master|\bm\.?(sc|eng|a|ba)\b/, "master's degree", "masters degree", "master's", "masters", "master"], [/ph\.?d|doctor/, "doctorate", "phd", "doctor of philosophy (ph.d.)"], [/diploma/, "diploma", "college diploma", "advanced diploma"]]) if (re.test(n)) { out.push(...as); break; }
    if (key === "phoneType") out.push("cell", "cellular", "mobile phone", "cell phone");
    return [...new Set(out)];
  };
  const DECLINE = /prefer not|decline|(do not|don't) (wish|want|care)|not to (answer|say|disclose|identify|self)|choose not|rather not|prefere ne pas|ne souhaite pas/;

  const NEAR = [[/software engineering/, "Computer Engineering, Computer Science"], [/computer engineering/, "Software Engineering, Computer Science"]];
  const programs = (edu) => String(edu.fieldAlso || NEAR.find(([re]) => re.test(norm(edu.field)))?.[1] || "").split(/[,;\n]/).map((x) => x.trim()).filter((x) => x && norm(x) !== norm(edu.field));
  // "Engineering, Software" and "Computer/Software Engineering" are Software Engineering. "Software Engineering Technology" is another program.
  function chooseField(o, v) {
    const n = norm(v), set = (x) => words(x).sort().join(" "), only = (test) => only1(o, test);
    for (const test of [(x) => x === n, (x) => set(x) === set(n), (x) => x.startsWith(n) && /^\s*([(,/:-]|general\b)/.test(x.slice(n.length)), (x) => x.split(/\s*[/,&()]\s*|\s+(?:and|or)\s+/).includes(n)]) { const i = only(test); if (i >= 0) return i; }
    return -1;
  }

  // "How did you hear about us?" lists the same few places in many wordings. Each family is one place; the first option of
  // the family is picked. If the form doesn't offer the company's site, the next closest true family is tried.
  const HEAR = {
    site: (x) => !/job (board|site)|third|search|linkedin|indeed|glassdoor|social|school|university|college|other|referr|agency|news/.test(x) && (/\b(career|careers|job|jobs|employment) ?(site|page|website|web ?site|portal|section)\b|\b(company|corporate|our|employer|official|firm|organi[sz]ation)('s)? ?(career|careers)? ?(web ?)?(site|page)|\b(web ?site|careers)\b$|\.(com|ca|io)\b/.test(x)),
    linkedin: (x) => /linked ?in/.test(x), indeed: (x) => /indeed/.test(x), glassdoor: (x) => /glassdoor/.test(x), handshake: (x) => /handshake/.test(x),
    school: (x) => /(school|university|college|campus|co-?op|career (centre|center|services|fair))/.test(x), referral: (x) => /referr|friend|employee|colleague/.test(x),
    board: (x) => /job (board|site|posting|search)|online (ad|job|posting)|jobboard/.test(x), web: (x) => /internet|online|search engine|google|web search|web$/.test(x), other: (x) => /^other\b|^autre/.test(x),
  };
  function chooseHear(o, v) {
    const n = norm(v), mine = Object.keys(HEAR).find((k) => HEAR[k](n)) || "other";
    const order = { site: ["site", "web", "board", "other"], board: ["board", "web", "other"], web: ["web", "board", "other"] }[mine] || [mine, "other"];
    const exact = o.indexOf(n);
    if (exact >= 0) return exact;
    for (const k of order) { const i = o.findIndex((x) => x && HEAR[k](x)); if (i >= 0) return i; }
    return -1;
  }
  const LEVEL = [/none|no (knowledge|proficiency)|not at all|\bn\/a\b|don't speak/, /basic|beginner|elementary|\ba[12]\b|limited|some/, /intermediate|conversational|\bb[12]\b|working|moderate/, /advanced|professional|\bc1\b|proficient/, /native|fluent|bilingual|mother tongue|\bc2\b|first language/];
  const YEARS = [/\b(1st|first|freshman|1)\b/, /\b(2nd|second|sophomore|2)\b/, /\b(3rd|third|junior|3)\b/, /\b(4th|fourth|senior|4|final)\b/, /\b(5th|fifth|5)\b/];
  const only1 = (o, test) => { const hit = o.flatMap((x, i) => (test(x, i) ? [i] : [])); return hit.length === 1 ? hit[0] : -1; };
  const SEASON = { spring: [4, 6], summer: [6, 8], fall: [9, 12], autumn: [9, 12], winter: [1, 3] };
  // Does an option such as "Spring/Summer 2027", "May - Aug 2028" or "December 2027 - June 2028" contain this month?
  function holds(x, d) {
    const parts = [...x.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|\b(spring|summer|fall|autumn|winter)\b|\b(20\d\d)\b/g)];
    const marks = [], years = parts.filter((p) => p[3]).map((p) => +p[3]);
    if (!years.length || /before|after|later|earlier|prior/.test(x)) return false;
    for (let i = 0; i < parts.length; i++) {
      if (parts[i][3]) continue;
      const y = +(parts.slice(i).find((p) => p[3]) || parts.findLast((p) => p[3]))[3];
      const [a, b] = parts[i][1] ? Array(2).fill(MONTH.findIndex((m) => m.toLowerCase().startsWith(parts[i][1])) + 1) : SEASON[parts[i][2]];
      marks.push([y * 12 + a, y * 12 + b]);
    }
    if (!marks.length) return false;
    const at = +d.y * 12 + d.m, lo = Math.min(...marks.map((m) => m[0])), hi = Math.max(...marks.map((m) => m[1]));
    return at >= lo && at <= hi;
  }
  function chooseGpa(o, v) {
    const g = parseFloat(v), near = o.map((x) => parseFloat(x.match(/\d(\.\d+)?/)?.[0]));
    if (!g || g > 4.5) return -1;
    let i = o.findIndex((x) => /^\d(\.\d+)?$/.test(x) && parseFloat(x) === g);
    if (i >= 0) return i;
    i = only1(o, (x) => { const m = x.match(/(\d\.?\d*)\s*(?:-|–|to)\s*(\d\.?\d*)/); return m && g >= +m[1] && g <= +m[2]; });
    if (i >= 0) return i;
    if (o.filter((x) => /^\d(\.\d+)?$/.test(x)).length > 3) return near.indexOf(Math.floor(g * 10 + 1e-6) / 10); // "3.76" where the list has 3.7: never rounded up
    return -1;
  }

  // "Toronto, ON" in a list of offices. The job's own city first: that is the job you are applying for.
  function chooseCity(o, { cities, places, heading }) {
    const town = (x) => norm(x).split(/\s*[,(]| - /)[0], on = o.map(town), at = (t) => { const hit = on.flatMap((x, i) => (x && x === t ? [i] : [])); return hit.length === 1 ? hit[0] : -1; };
    const top = norm(heading), said = on.map((x, i) => (x.length > 3 && o[i] !== "no selection" && x !== "other" && new RegExp(`(^|[^a-z])${x.replace(/[^a-z0-9 ]/g, ".")}([^a-z]|$)`).test(top) ? i : -1)).filter((i) => i >= 0);
    const here = [...new Set(places.map(town).map(at).filter((i) => i >= 0))], job = here.length ? here : said, mine = cities.map(town).map(at).filter((i) => i >= 0);
    return mine.find((i) => job.includes(i)) ?? (job.length === 1 ? job[0] : job.length ? -1 : mine[0] ?? -1);
  }

  // Picks the one option that matches. Two possible matches count as no match.
  function choose(options, ans, key) {
    // "Aug", "08" or "8 - August" for a month on its own.
    if (ans?.month) { const name = MONTH[ans.month - 1].toLowerCase(), hits = options.flatMap((o, i) => { const t = norm(o), w = t.match(/\p{L}+/u)?.[0]; return (w ? w.length >= 3 && name.startsWith(w) : /^\d+$/.test(t) && +t === ans.month) ? [i] : []; }); if (hits.length === 1) return hits[0]; }
    const o = options.map(norm), only = (test) => { const hit = o.flatMap((x, i) => (test(x) ? [i] : [])); return hit.length === 1 ? hit[0] : -1; };
    if (key === "agree") return only((x) => /^(yes|oui|(i |j')?(have read|agree|accept|acknowledge|consent|certify|confirm|understand|lu)|agreed|accepted|acknowledged|confirmed)/.test(x) && !/\bnot\b|n't\b|disagree/.test(x));
    if (ans.stay && o.some((x) => /(authori[sz]ed|eligible|entitled|allowed|permitted) to work/.test(x))) {
      const kind = (x) => (/\bnot (currently |legally |presently )?(authori[sz]ed|eligible|entitled|allowed|permitted)/.test(x) ? "none" : /\b(will|do|does|can) ?not\b|won't|can't/.test(x) ? "ends" : /continue|next (two|2) years/.test(x) ? "on" : "");
      return only((x) => kind(x) === ans.stay);
    }
    if (ans.yesno !== undefined) {
      const want = ans.yesno ? /^(yes|oui|true|y$)\b/ : /^(no|non|false|n$)\b(?! (answer|preference))/;
      // "Yes / No / I need sponsorship": more than one could be true, so leave it.
      if (key === "auth" && o.some((x) => /sponsor|visa|permit/.test(x))) return -1;
      // "Yes, for any employer" or "Yes, for my present employer": working for a new one without sponsorship means the first.
      const i = only((x) => want.test(x));
      return i < 0 && ans.yesno && ans.any ? only((x) => want.test(x) && /\bany (employer|company|organi[sz]ation)|tout employeur|n'importe quel employeur/.test(x) && !/\bnot\b|except/.test(x)) : i;
    }
    if (ans.date) {
      const d = ym(ans.date), m = d.m && MONTH[d.m - 1].toLowerCase();
      if (m) { const i = only((x) => x.includes(d.y) && (x.match(/\b20\d\d\b/g) || []).length < 2 && !/(-|–| to ).*[a-z]/.test(x) && (x.includes(m) || new RegExp(`\\b${m.slice(0, 3)}\\b`).test(x) || x.includes(`${String(d.m).padStart(2, "0")}/`))); if (i >= 0) return i; }
      if (m) { const i = only((x) => holds(x, d)); if (i >= 0) return i; }
      return only((x) => x === d.y);
    }
    if (ans.cities) return chooseCity(o, ans);
    if (ans.count !== undefined) { const n = ans.count, i = only((x) => x === String(n) || new RegExp(`^${n}\\s*(co-?op|work|internship)?\\s*(terms?|placements?|internships?)$`).test(x)); return i >= 0 ? i : only((x) => { const more = x.match(/^(\d+)\s*(\+|or more|and (above|over|more))/), r = x.match(/^(\d+)\s*(-|–|to)\s*(\d+)\b/); return more ? n >= +more[1] : r ? n >= +r[1] && n <= +r[3] : n === 0 && /^(none|zero)\b/.test(x); }); }
    if (ans.years !== undefined) return chooseYears(o, ans.years);
    if (ans.tries) { // in order: the exact words first, then an option that starts with them or has them as a part of its own
      for (const t of ans.tries) for (const test of [(x) => aliases("", t).includes(x), (x) => x.startsWith(norm(t)) && !/[a-z]/.test(x[norm(t).length] || ""), (x) => x.split(/\s*[/,&()|-]\s*|\s+and\s+/).includes(norm(t))]) { const i = o.findIndex(test); if (i >= 0) return i; }
      return -1;
    }
    if (key === "hear") return chooseHear(o, ans.value);
    if (key === "field") return chooseField(o, ans.value);
    if (key === "gpa") return chooseGpa(o, ans.value);
    if (key === "season") { const w = words(ans.value); return only((x) => w.every((y) => x.includes(y))); }
    if (key === "timezone") { const z = norm(ans.value).split(" ")[0]; return only((x) => x.includes(z) && !/europe|australia|africa|indonesia/.test(x)); }
    if (["termLength", "termPreferred"].includes(key) && ans.months) return only((x) => new RegExp(`(^|\\D)${ans.months}\\D*months?`).test(x) || x === String(ans.months));
    if (key === "yearOfStudy") { const n = YEARS.findIndex((r) => r.test(norm(ans.value))); return n < 0 ? -1 : only((x) => YEARS[n].test(x)); }
    if (key === "french" || key === "english") {
      const lv = LEVEL.findLastIndex((r) => r.test(norm(ans.value)));
      if (lv < 0) return -1;
      if (o.some((x) => /^(yes|oui)\b/.test(x))) return lv === 1 || lv === 2 ? -1 : only((x) => (lv >= 3 ? /^(yes|oui)\b/ : /^(no|non)\b/).test(x)); // in between: your call
      const i = only((x) => LEVEL.findLastIndex((r) => r.test(x)) === lv);
      return i < 0 && lv === 4 ? only((x) => /^full (professional )?proficien/.test(x)) : i; // a scale that ends at "Full proficiency"
    }
    if (key === "skills") { // "Python (Programming Language)" is Python; "Python Scripting Tools" is something else
      const n = norm(ans.value), i = o.indexOf(n);
      if (i >= 0) return i;
      const j = o.findIndex((x) => x.startsWith(n + " ("));
      if (j >= 0) return j;
      // "REST APIs" and "REST API", "Node.js" and "NodeJS". C, C++ and C# stay apart.
      const tight = (x) => x.replace(/[^a-z0-9+#]/g, "").replace(/(.{4,})s$/, "$1");
      // "Microsoft Excel" is Excel, "React.js (Library)" is React, "Elastic Compute Cloud (EC2)" is AWS EC2.
      const bare = (x) => tight(x.replace(/^(microsoft|ms|apache|adobe|atlassian|amazon|aws) /, "").replace(/ \(.*\)$/, "").replace(/\.js$/, "")), short = n.replace(/^(aws|amazon) /, "");
      const k = o.findIndex((x) => tight(x) === tight(n));
      return k >= 0 ? k : o.findIndex((x) => bare(x) === bare(n) || x.endsWith(`(${n})`) || // the first one listed wins
        x.endsWith(`(${short})`));
    }
    if (DECLINE.test(norm(ans.value))) return only((x) => DECLINE.test(x));
    const names = aliases(key, ans.value);
    for (const n of names) { const i = only((x) => x === n); if (i >= 0) return i; }
    for (const n of names) if (n.length > 2) { const i = only((x) => x.startsWith(n) && !/[a-z]/.test(x[n.length] || "")); if (i >= 0) return i; }
    if (key === "faculty") { const n = norm(ans.value); return only((x) => new RegExp(`(^|[^a-z])${n.replace(/[^a-z0-9 ]/g, ".")}([^a-z]|$)`).test(x)); }
    if (ans.city) { const c = norm(ans.city), bits = norm(ans.value).split(", ").slice(1); return o.findIndex((x) => x.startsWith(c) && bits.every((w) => aliases("", w).some((y) => new RegExp(`(^|[^a-z])${y}([^a-z]|$)`).test(x)))); }
    return -1;
  }

  // Shorter ways to search for the same thing: "Computer Science (Co-op)" is listed as "Computer Science".
  const wordings = (v, key) => { const s = String(v).trim(); return key === "field" || key === "school" ? [...new Set([s, s.replace(/\s*\(.*?\)/g, "").trim(), s.split(/\s+[-–—|]\s+|,\s/)[0].trim(), s.replace(/^the /i, "")])].filter((x) => x.length > 2) : [s]; };

  // "If yes, explain. If no, type N/A": what the question just before it says about this box.
  // "no" means it doesn't apply, "yes" that it's yours to write, "open" that the question before it has no answer yet. Nothing when it's no such box.
  function followUp(label, before) {
    const q = unnumbered(norm(label)), m = q.match(/^if (you (answered|selected|chose) )?["']?(yes|other)\b/);
    if (!m || !before) return "";
    if (m[3] === "yes" ? !before.yesno : before.key !== "hear") return "";
    const v = norm(before.value);
    if (!v) return "open";
    if (m[3] === "yes") return /^(no|non)\b/.test(v) ? "no" : "yes";
    return /\b(other|autre)\b/.test(v) || (/referr/.test(q) && HEAR.referral(v)) ? "yes" : "no";
  }

  // Saved answers are reused only for practically the same question.
  const words = (s) => unnumbered(norm(s)).replace(/[^a-z0-9' ]+/g, " ").split(" ").filter((w) => w && !/^(the|a|an|to|of|please|you|your|do|are|is|in|for|or|and|be|le|la|les|de)$/.test(w));
  const KEYWORDS = /^(not|no|without|never|canada|canadian|us|usa|states|uk|now|future|current|currently|previously|\d+|yes|if|sponsorship|visa|citizen|resident|minimum|maximum|full|part|summer|fall|winter|spring|\w+n't)$/;
  function findSaved(label, saved = []) {
    if (!canRemember(label)) return null;
    const q = words(label), qs = new Set(q);
    if (!q.length) return null;
    return saved.find((s) => {
      const w = new Set(words(s.q)), all = new Set([...w, ...qs]);
      if ([...all].some((x) => KEYWORDS.test(x) && w.has(x) !== qs.has(x))) return false;
      return [...all].filter((x) => w.has(x) && qs.has(x)).length / all.size >= 0.85;
    }) || null;
  }
  // Work rights and past employment change with the job's country or company, so those answers are never carried to another form.
  const canRemember = (label) => { const q = norm(label); return !/\b(?:authori[sz]|visa|sponsor|immigration|citizen|eligib|parrainage|autorise|permis de travail|previously employed)/.test(q) && !["auth", "sponsor", "authNoSponsor", "prevEmployed", "events", "prefLocations"].includes(classify(label)?.key) && q.length > 3 && !SECRET.test(q) && !PROMISE.test(q) && !COMPANY_SPECIFIC.test(q) && !/^(if|si) /.test(q) && !/^(listening|speaking|reading|writing|overall|comprehension)\b/.test(q); }; // language rows look the same for every language

  // The top search result, when it has the whole skill in its name: "K-Means Clustering" for K-Means. Never Excel-DNA for Excel,
  // JavaScript for Java or React Native for React: those are other skills.
  function topSkill(top, skill) {
    const n = norm(skill), x = norm(top);
    if (n.length < 3 || /\b(native|server)\b/.test(x.replace(n, "")) || x.split(" ").length > n.split(" ").length + 2) return false;
    return new RegExp(`(^|[ (/])${n.replace(/[^a-z0-9 ]/g, "\\$&")}($|[ )/,])`).test(x);
  }

  // The skills for one job: those on its resume first, then the rest of yours. Never the same one twice.
  const sameSkill = (x) => norm(x).replace(/\s*\(.*\)$/, "").replace(/[^a-z0-9+#]/g, "").replace(/(.{4,})s$/, "$1");
  function skillsFor(resume, own) { const seen = new Set(); return [...(resume || []), ...String(own || "").split(/[,;\n]/)].map((x) => x.trim()).filter((x) => { const k = sameSkill(x); return k && !seen.has(k) && seen.add(k); }).join(", "); }

  // Finding a resume in the list. Every word typed must appear somewhere in its company, job title or file name.
  const about = (r) => norm(`${r.company || ""} ${r.title || ""} ${r.label || ""} ${r.name || ""}`);
  const searchResumes = (list, typed) => { const want = norm(typed).split(/[^\p{L}\d+#]+/u).filter(Boolean); return want.length ? list.filter((r) => { const t = about(r); return want.every((w) => t.includes(w)); }) : list; };
  // How well a resume fits the page you're on: 0 for another company, more when the job title matches too.
  // The employer's own number for the posting settles it: two jobs there can have the same title.
  function fitsPage(r, page, whole = "") {
    const ref = norm(r.ref || ""), at = norm(`${page} ${whole}`), fit = titleFit(r, page, whole);
    if (ref && new RegExp(`${ref.replace(/[^a-z0-9]/g, "\\$&")}(?!\\d)`).test(at)) return Math.max(fit, 2.5);
    return ref && /(^|[_/=])(jr|req|r)[-_]?\d{5,}/.test(norm(page)) ? Math.min(fit, 1.5) : fit;
  }
  // The resumes built for exactly this job, by its number if the page shows one. Any other resume there is for another job.
  const forThisJob = (list) => { const best = Math.max(0, ...list.map((r) => r.fit || 0)); return best < 1.99 ? [] : list.filter((r) => r.fit >= (best >= 3 ? 3 : best >= 2.5 ? 2.5 : 1.99)); };
  function titleFit(r, page, whole) {
    const seen = norm(page), title = [...new Set(words(r.title || ""))].filter((w) => w.length > 2), who = norm(r.company || "").split(/[^\p{L}\d]+/u).filter((w) => w && !/^(the|le|la|les)$/.test(w))[0] || "";
    if (who.length < 3 || !(who.length < 5 ? new RegExp(`(^|[^\\p{L}\\d])${who}([^\\p{L}\\d]|$)`, "u").test(seen) : seen.includes(who))) {
      // Some application pages name the job but not the company, or only further down. A long title that matches fully is that job.
      const has = title.filter((w) => seen.includes(w)).length;
      return title.length && has === title.length && (title.length >= 5 || (title.length >= 2 && who.length > 2 && new RegExp(`(^|[^\\p{L}\\d])${who}([^\\p{L}\\d]|$)`, "u").test(norm(whole)))) ? 1.99 : 0;
    }
    return 1 + (title.length ? title.filter((w) => seen.includes(w)).length / title.length : 0);
  }

  return { agreeable, forThisJob, topSkill, skillsFor, searchResumes, fitsPage, MONTH, norm, wordings, classify, answer, choose, followUp, findSaved, canRemember, longDate, ym };
})();
