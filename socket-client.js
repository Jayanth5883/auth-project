
import { io } from "socket.io-client";
import { createInterface } from "node:readline/promises";
import {stdin,stdout} from "node:process";
import "dotenv/config";


const serverUrl=process.env.SERVER_ENV ==="production" ? process.env.PRODUCTION_SERVER_URL: process.env.LOCAL_SERVER_URL;

// Ask for login credentials
const rl =createInterface({input:stdin, output:stdout});
const email=await rl.question("Enter email: ");

const password =await rl.question("enter password: ");

// Select the purpose of this client 
const clientMode=await rl.question("Enter sender or reciever:");

let receiverId;
let message;
if(clientMode ==="sender"){
    receiverId=await rl.question("Enter reciever user ID:");
    message=await rl.question("Enter your message:");
}
rl.close();

// Automatically login and retrive accessToken
const response=await fetch(`${serverUrl}/auth/login`,{
    method:"POST",
    headers:{
        "Content-Type":"application/json"
    },
    body:JSON.stringify({email,password})
});

const loginData=await response.json();

if(!response.ok || !loginData.accessToken){
    console.log("Login failed:", loginData.message || "Access token not recieved");
    process.exit(1);
}

const accessToken =loginData.accessToken;

console.log("Login successful!");

// Connect to Socket.IO using the retrived JWT
const socket=io(serverUrl,{
    auth:{
        token:accessToken
    }
});

socket.on("connect", () => {
    console.log("Connected successfully!");
    console.log("Socket ID:", socket.id);
    if(clientMode==="sender"){
        socket.emit("private:message",{
            receiverId,
            message
        })
        console.log("Private message sent!");
    }

});

socket.on("connect_error", (error) => {
    console.log("Socket connection rejected:", error.message);
});

socket.on("disconnect", (reason) => {
    console.log("Disconnected:", reason);
});


// LIsten for employee created 
socket.on("employee:created",(employee)=>{
    console.log("New employee notification recieved!");
    console.log(employee);
})

// Listen for employee update 
socket.on("employee:updated",(employee)=>{
    console.log("Employee updated notification recieved !");
    console.log(employee);
});

// Listen for employee deletion 
socket.on("employee:deleted",(employeeId)=>{
    console.log("Employee deleted notification recieved!");
    console.log("Deleted employee ID:",employeeId);
})

// Listen for client came online 
socket.on("user:online",(data)=>{
    console.log(`User ${data.userId} came online`);
})

// Listen for client came offline
socket.on("user:offline",(data)=>{
    console.log(`User ${data.userId} went offline`);
})

// Listen for message from sender
socket.on("private:message",(data)=>{
    console.log("New private message recieved!");
    console.log("Sender:",data.senderId);
    console.log("message:",data.message);
})
