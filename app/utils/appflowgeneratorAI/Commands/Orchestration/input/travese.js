
const fs = require("fs");
const path = require("path");

//

const CONFIG = {
  PATHS: {
    PROJECT_ROOT: path.resolve(__dirname, '../../../../../../'),
    OUTPUT_RELATIVE_DIR: 'app/utils/appflowgeneratorAI/commands/Orchestration/aiOutput/',

    TMP_RELATIVE_DIR:
      'app/utils/appflowgeneratorAI/promptFile',

    EXPORT_PREFIX:
      '7.7.0.9.Derive_Information_Requirements'
  }
}
const OUTPUT_DIR = path.join(
  CONFIG.PATHS.PROJECT_ROOT,
  CONFIG.PATHS.OUTPUT_RELATIVE_DIR
);
console.log(generateOutputFilePath())


function generateOutputFilePath() {
  const now = new Date();

  const day = String(now.getDate()).padStart(2, '0');

  const month = String(now.getMonth() + 1).padStart(2, '0');

  const year = String(now.getFullYear()).slice(-2);

  let hours = now.getHours();

  const minutes = String(now.getMinutes()).padStart(2, '0');

  const ampm = hours >= 12 ? 'pm' : 'am';

  hours = hours % 12 || 12;

  const formattedHours = String(hours).padStart(2, '0');

  const timestamp =
    `${day}-${month}-${year}_${formattedHours}:${minutes}${ampm}`;

  const outputDirectory = path.dirname(OUTPUT_DIR);

  return path.join(
    OUTPUT_DIR,
    `${CONFIG.PATHS.EXPORT_PREFIX}.${timestamp}.md`
  );
}

// const objectsMatrixContent = traverse();
// console.log(objectsMatrixContent)

// let cleanJsonArray1=extractDomain_Niche_Main_Content(objectsMatrixContent.businessObjects)



// let base ={
//   domain:cleanJsonArray1.primarydataset.domain,
//   niche:cleanJsonArray1.primarydataset.niche,
//   business_obj:cleanJsonArray1.mainContent,
//   actor_fields:objectsMatrixContent.actorsListObjects
//   //topologyExistingPreciseContent:getmermaidcontent()
// }
// console.log(base);


function extractDomain_Niche_Main_Content(objectsData)
{
    
        
        let interim = JSON.parse(objectsData)
       
        let domain=interim.domain
        let niche=interim.niche
        let base1=
        {
            primarydataset:{
            domain:domain,
            niche:niche
            }
        }
        delete interim.domain;
        delete interim.niche;
        base1.mainContent=interim
        //JSON.stringify(base1,null,4)
        
        return base1
}

function traverse()
{
    console.log(process.argv)
const inputPath = process.argv[2];
const inputPath1 = process.argv[3];

if (!inputPath) {
    throw new Error("Input file path was not supplied.");
}


const content = fs.readFileSync(inputPath, "utf8");
const content1 = fs.readFileSync(inputPath1, "utf8");

console.log("\nSTAGE 2 READ FILE CONTENT:");

console.log("\nEXTRACTED BUSINESS OBJECTS:");

let  businessObjects = extractAssistantResponse(content);
let  actorsListObjects = extractAssistantResponse(content1);


return {    
businessObjects: businessObjects,
actorsListObjects: actorsListObjects
};

function extractAssistantResponse(text) {
    const match = text.match(/^\s*Assistant:\s*/im);

    if (!match) {
        return text.trim();
    }

    return text.slice(match.index + match[0].length).trim();
}
}