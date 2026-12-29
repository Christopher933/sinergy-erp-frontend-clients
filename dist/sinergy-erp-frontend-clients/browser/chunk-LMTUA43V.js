async function n(t){if(!(t?.error instanceof Blob))return t;try{return{status:t.status,error:JSON.parse(await t.error.text())}}catch{return t}}export{n as a};
